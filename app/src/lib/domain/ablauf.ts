// Ablauf eines Turniertags: aus der Reihenfolge der Spiele je Feld die Anfangszeiten berechnen.
// - Gespielte Spiele zählen mit ihren tatsächlichen Zeiten, das laufende mit dem erwarteten Ende.
// - Offene Spiele folgen nach denselben Regeln wie die Zeitplanung (Pause nach Spiel, längere Pause beim
//   Gruppenwechsel, Erholung der Mannschaften, feste Pausenblöcke).
// - Prognose: nie früher als geplant (Mannschaften und Publikum richten sich nach dem Plan).
// - Neuplanung nach Verschieben: ohne Untergrenze, ab Turnierbeginn.
// Zeiten in Minuten ab Mitternacht (Bruchteile erlaubt).
import { dauer, ueberPausen, type ZPause } from './zeitplan.ts';

export type AGruppe = { id: number; halbzeit: number; halbzeitpause: number; halbzeiten?: number; pauseNachSpiel: number; zyklus?: string | null; fruehestens?: number | null };
export type ASpiel = {
	id: number;
	gruppeId: number;
	heim: number;
	gast: number;
	/** K.-o.-Spiel: erst nach diesen Spielen möglich */
	nach?: number[];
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

export function ablaufBerechnen(e: AEingabe): Map<number, { start: number; ende: number }> {
	const gruppe = new Map(e.gruppen.map((g) => [g.id, g]));
	const aus = new Map<number, { start: number; ende: number }>();
	const pos = e.felder.map(() => 0);
	const feldEnde = e.felder.map(() => ({ ende: e.beginn, gruppeId: null as number | null }));
	const frei = new Map<number, number>(); // Mannschaft → Ende ihres letzten Spiels

	const alleIds = new Set(e.felder.flat().map((s) => s.id));
	/** wartet noch auf ein Spiel, das (auf einem anderen Feld) noch nicht eingeplant ist */
	const wartet = (s: ASpiel) => !s.ist && !!s.nach?.some((id) => alleIds.has(id) && !aus.has(id));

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
		for (const id of s.nach ?? []) st = Math.max(st, (aus.get(id)?.ende ?? -Infinity) + G.pauseNachSpiel);
		if (G.fruehestens != null) st = Math.max(st, G.fruehestens);
		if (e.nichtVorPlan) st = Math.max(st, s.plan);
		st = ueberPausen(st, dauer(G), e.pausen);
		return { s, start: st, ende: st + dauer(G) };
	};

	// Felder laufen parallel: immer das Spiel mit dem frühesten möglichen Beginn als Nächstes festlegen
	for (;;) {
		let best: ReturnType<typeof kandidat> | null = null;
		let bestFeld = -1;
		const offen = e.felder.map((_, f) => f).filter((f) => pos[f] < e.felder[f].length);
		const bereit = offen.filter((f) => !wartet(e.felder[f][pos[f]]));
		for (const f of bereit.length ? bereit : offen) {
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

/** Wie minutenWien, aber nach Mitternacht weitergezählt (24:10 = 1450), wenn das Turnier am Nachmittag oder Abend begonnen hat. */
export function tagesMinuten(ms: number, beginn: number): number {
	const m = minutenWien(ms);
	return beginn >= 12 * 60 && m < 6 * 60 ? m + 1440 : m;
}

/** Verspätung in ganzen Minuten (positiv = später als geplant). */
export const verspaetung = (prognose: number, plan: number) => Math.round(prognose - plan);
