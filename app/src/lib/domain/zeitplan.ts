// Zeitplan eines Turniertags.
// Regeln (aus dem Mockup übernommen):
// - Jede Gruppe spielt immer auf demselben Feld (fest gewählt oder automatisch verteilt, große Gruppen zuerst).
// - Gruppen mit gleichem Zyklus spielen im Wechsel auf demselben Feld.
// - Spieldauer = 2 × Halbzeit + Halbzeitpause; danach „Pause nach Spiel“.
// - Wechselt auf einem Feld die Gruppe, gilt die längere „Pause beim Gruppenwechsel“.
// - Eine Mannschaft spielt nie gleichzeitig und bekommt nach jedem Spiel mindestens die Pause ihrer Gruppe.
// - In feste Pausenblöcke wird kein Spiel gelegt.
// Zeiten in Minuten ab Mitternacht.

export type ZGruppe = {
	id: number;
	reihenfolge: number;
	halbzeit: number;
	halbzeitpause: number;
	/** 1 = eine durchgehende Spielzeit ohne Pause (Grümpelturnier) */
	halbzeiten?: number;
	pauseNachSpiel: number;
	feld: 'auto' | number;
	zyklus?: string | null;
};
export type ZSpiel = {
	id: number;
	gruppeId: number;
	nr: number;
	heim: number;
	gast: number;
	/** beendete/laufende Spiele bleiben, wo sie sind */
	fix?: { feld: number; start: number; ende: number };
};
export type ZPause = { beginn: number; dauer: number };
export type ZEingabe = {
	beginn: number;
	felder: number;
	pauseGruppenwechsel: number;
	pausen: ZPause[];
	gruppen: ZGruppe[];
	spiele: ZSpiel[];
};
export type ZErgebnis = {
	spiele: Map<number, { feld: number; start: number }>;
	feldJeGruppe: Map<number, number>;
};

export const dauer = (g: Pick<ZGruppe, 'halbzeit' | 'halbzeitpause' | 'halbzeiten'>) => (g.halbzeiten === 1 ? g.halbzeit : 2 * g.halbzeit + g.halbzeitpause);

export function hhmm(s: string): number {
	const [h, m] = s.split(':').map(Number);
	return h * 60 + (m || 0);
}
export function uhrzeit(min: number): string {
	const m = ((Math.round(min) % 1440) + 1440) % 1440;
	return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function ueberPausen(start: number, d: number, pausen: ZPause[]): number {
	let st = start;
	let geaendert = true;
	while (geaendert) {
		geaendert = false;
		for (const p of pausen) {
			const ende = p.beginn + p.dauer;
			if (st < ende && st + d > p.beginn) {
				st = ende;
				geaendert = true;
			}
		}
	}
	return st;
}

/** Gruppen zu Einheiten zusammenfassen (Gruppen im Wechsel bilden eine Einheit), in Gruppen-Reihenfolge. */
export function einheiten(gruppen: ZGruppe[]): ZGruppe[][] {
	const sortiert = [...gruppen].sort((a, b) => a.reihenfolge - b.reihenfolge);
	const key = (g: ZGruppe) => g.zyklus || `#${g.id}`;
	const gesehen = new Set<string>();
	const out: ZGruppe[][] = [];
	for (const g of sortiert) {
		const k = key(g);
		if (gesehen.has(k)) continue;
		gesehen.add(k);
		out.push(sortiert.filter((x) => key(x) === k));
	}
	return out;
}

export function planeZeitplan(e: ZEingabe): ZErgebnis {
	const F = Math.max(1, e.felder);
	const gruppe = new Map(e.gruppen.map((g) => [g.id, g]));
	const last = Array.from({ length: F }, () => ({ ende: e.beginn, gruppeId: null as number | null }));
	const belegt = new Map<number, number>();
	const ergebnis = new Map<number, { feld: number; start: number }>();

	const pauseZwischen = (vorher: number | null, jetzt: number) => {
		if (vorher === null) return 0;
		const G = gruppe.get(jetzt)!;
		const V = gruppe.get(vorher);
		const gleich = vorher === jetzt || (!!G.zyklus && V?.zyklus === G.zyklus);
		return gleich ? G.pauseNachSpiel : Math.max(G.pauseNachSpiel, e.pauseGruppenwechsel);
	};

	// feste Spiele zuerst eintragen
	for (const s of e.spiele.filter((x) => x.fix)) {
		const f = s.fix!;
		ergebnis.set(s.id, { feld: f.feld, start: f.start });
		if (f.feld <= F && f.ende >= last[f.feld - 1].ende) last[f.feld - 1] = { ende: f.ende, gruppeId: s.gruppeId };
		for (const t of [s.heim, s.gast]) belegt.set(t, Math.max(belegt.get(t) ?? -Infinity, f.ende));
	}

	// Feld je Einheit: schon gespielt > fest gewählt > automatisch (größte zuerst)
	const last0 = (g: ZGruppe) => e.spiele.filter((s) => s.gruppeId === g.id).length * (dauer(g) + g.pauseNachSpiel);
	const auslastung = Array(F).fill(0);
	const feldJeGruppe = new Map<number, number>();
	const frei: [ZGruppe[], number][] = [];
	for (const U of einheiten(e.gruppen)) {
		const lastU = U.reduce((s, g) => s + last0(g), 0);
		const gespielt = e.spiele.find((s) => s.fix && U.some((g) => g.id === s.gruppeId))?.fix?.feld;
		const fest = U.map((g) => g.feld).find((f) => f !== 'auto');
		const feld = gespielt && gespielt <= F ? gespielt : typeof fest === 'number' && fest <= F ? fest : null;
		if (feld) {
			U.forEach((g) => feldJeGruppe.set(g.id, feld));
			auslastung[feld - 1] += lastU;
		} else frei.push([U, lastU]);
	}
	frei
		.sort((a, b) => b[1] - a[1])
		.forEach(([U, l]) => {
			let f = 0;
			for (let i = 1; i < F; i++) if (auslastung[i] < auslastung[f]) f = i;
			U.forEach((g) => feldJeGruppe.set(g.id, f + 1));
			auslastung[f] += l;
		});

	// je Einheit die offenen Spiele im Reißverschluss einplanen
	for (const U of einheiten(e.gruppen)) {
		const f = feldJeGruppe.get(U[0].id)! - 1;
		const listen = U.map((g) => e.spiele.filter((s) => s.gruppeId === g.id && !s.fix).sort((a, b) => a.nr - b.nr));
		const q: ZSpiel[] = [];
		for (let i = 0; listen.some((l) => i < l.length); i++) for (const l of listen) if (l[i]) q.push(l[i]);
		while (q.length) {
			let best: ZSpiel | null = null;
			let bst = Infinity;
			for (const c of q.slice(0, 4)) {
				const G = gruppe.get(c.gruppeId)!;
				let st = last[f].ende + pauseZwischen(last[f].gruppeId, c.gruppeId);
				for (const t of [c.heim, c.gast]) {
					const b = belegt.get(t);
					if (b !== undefined) st = Math.max(st, b + G.pauseNachSpiel);
				}
				st = ueberPausen(st, dauer(G), e.pausen);
				if (st < bst) {
					bst = st;
					best = c;
				}
			}
			q.splice(q.indexOf(best!), 1);
			const G = gruppe.get(best!.gruppeId)!;
			const start = Math.round(bst);
			ergebnis.set(best!.id, { feld: f + 1, start });
			const ende = start + dauer(G);
			last[f] = { ende, gruppeId: best!.gruppeId };
			belegt.set(best!.heim, ende);
			belegt.set(best!.gast, ende);
		}
	}
	return { spiele: ergebnis, feldJeGruppe };
}
