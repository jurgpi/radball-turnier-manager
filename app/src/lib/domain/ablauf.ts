// Ablauf eines Turniertags: aus der Reihenfolge der Spiele je Feld die Anfangszeiten berechnen.
// - Gespielte Spiele zählen mit ihren tatsächlichen Zeiten, das laufende mit dem erwarteten Ende.
// - Offene Spiele folgen nach denselben Regeln wie die Zeitplanung (Pause nach Spiel, längere Pause beim
//   Gruppenwechsel, Erholung der Mannschaften, feste Pausenblöcke).
// - Prognose: nie früher als geplant (Mannschaften und Publikum richten sich nach dem Plan).
// - Neuplanung nach Verschieben: ohne Untergrenze, ab Turnierbeginn.
// Zeiten in Minuten ab Mitternacht (Bruchteile erlaubt).
import { dauer, type ZPause } from './zeitplan.ts';

export type AGruppe = { id: number; halbzeit: number; halbzeitpause: number; pauseNachSpiel: number; zyklus?: string | null };
export type ASpiel = {
	id: number;
	gruppeId: number;
	heim: number;
	gast: number;
	/** geplante Anfangszeit */
	plan: number;
	/** schon gespielt bzw. laufend: tatsächlicher Anfang und (erwartetes) Ende */
	ist?: { start: number; ende: number };
};
export type AEingabe = {
	beginn: number;
	pauseGruppenwechsel: number;
	pausen: ZPause[];
	gruppen: AGruppe[];
	/** Spiele je Feld in der Reihenfolge, in der sie gespielt werden */
	felder: ASpiel[][];
	/** true = Prognose (nicht vor dem Plan), false = Zeiten neu planen */
	nichtVorPlan: boolean;
};

function ueberPausen(start: number, d: number, pausen: ZPause[]) {
	let st = start;
	for (let geaendert = true; geaendert; ) {
		geaendert = false;
		for (const p of pausen)
			if (st < p.beginn + p.dauer && st + d > p.beginn) {
				st = p.beginn + p.dauer;
				geaendert = true;
			}
	}
	return st;
}

export function ablaufBerechnen(e: AEingabe): Map<number, { start: number; ende: number }> {
	const gruppe = new Map(e.gruppen.map((g) => [g.id, g]));
	const aus = new Map<number, { start: number; ende: number }>();
	const pos = e.felder.map(() => 0);
	const feldEnde = e.felder.map(() => ({ ende: e.beginn, gruppeId: null as number | null }));
	const frei = new Map<number, number>(); // Mannschaft → Ende ihres letzten Spiels

	const kandidat = (f: number) => {
		const s = e.felder[f][pos[f]];
		const G = gruppe.get(s.gruppeId)!;
		if (s.ist) return { s, start: s.ist.start, ende: s.ist.ende };
		const vorher = feldEnde[f].gruppeId;
		const V = vorher === null ? null : gruppe.get(vorher);
		const gleich = vorher === s.gruppeId || (!!G.zyklus && V?.zyklus === G.zyklus);
		let st = feldEnde[f].ende + (vorher === null ? 0 : gleich ? G.pauseNachSpiel : Math.max(G.pauseNachSpiel, e.pauseGruppenwechsel));
		for (const m of [s.heim, s.gast]) {
			const b = frei.get(m);
			if (b !== undefined) st = Math.max(st, b + G.pauseNachSpiel);
		}
		if (e.nichtVorPlan) st = Math.max(st, s.plan);
		st = ueberPausen(st, dauer(G), e.pausen);
		return { s, start: st, ende: st + dauer(G) };
	};

	// Felder laufen parallel: immer das Spiel mit dem frühesten möglichen Beginn als Nächstes festlegen
	for (;;) {
		let best: ReturnType<typeof kandidat> | null = null;
		let bestFeld = -1;
		for (let f = 0; f < e.felder.length; f++) {
			if (pos[f] >= e.felder[f].length) continue;
			const k = kandidat(f);
			if (!best || k.start < best.start) {
				best = k;
				bestFeld = f;
			}
		}
		if (!best) break;
		aus.set(best.s.id, { start: best.start, ende: best.ende });
		feldEnde[bestFeld] = { ende: Math.max(feldEnde[bestFeld].ende, best.ende), gruppeId: best.s.gruppeId };
		for (const m of [best.s.heim, best.s.gast]) frei.set(m, Math.max(frei.get(m) ?? -Infinity, best.ende));
		pos[bestFeld]++;
	}
	return aus;
}

/** Uhrzeit in Wien als Minuten ab Mitternacht (mit Bruchteil). */
export function minutenWien(ms: number): number {
	const t = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Vienna', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
		.formatToParts(new Date(ms))
		.reduce<Record<string, number>>((o, p) => (p.type === 'literal' ? o : { ...o, [p.type]: Number(p.value) }), {});
	return t.hour * 60 + t.minute + t.second / 60;
}

/** Verspätung in ganzen Minuten (positiv = später als geplant). */
export const verspaetung = (prognose: number, plan: number) => Math.round(prognose - plan);
