// Tabelle einer Gruppe: 3 Punkte Sieg, 1 Unentschieden, 0 Niederlage;
// Reihung nach Punkten, Tordifferenz, erzielten Toren. Gestrichene Spiele zählen nicht.
// Disqualifizierte Mannschaften stehen am Ende; bei „annullieren“ zählen ihre Spiele für niemanden.

export type Ergebnis = {
	heim: number;
	gast: number;
	toreHeim: number;
	toreGast: number;
	beendet: boolean;
	gestrichen?: boolean;
};

export type Zeile = {
	mannschaft: number;
	spiele: number;
	siege: number;
	unentschieden: number;
	niederlagen: number;
	tore: number;
	gegentore: number;
	differenz: number;
	punkte: number;
	disqualifiziert?: boolean;
};

export type Disqualifikation = 'annullieren' | 'wo';

export function tabelle(mannschaften: number[], spiele: Ergebnis[], dq: Map<number, Disqualifikation> = new Map()): Zeile[] {
	const z = new Map<number, Zeile>(
		mannschaften.map((m) => [
			m,
			{ mannschaft: m, spiele: 0, siege: 0, unentschieden: 0, niederlagen: 0, tore: 0, gegentore: 0, differenz: 0, punkte: 0 }
		])
	);
	for (const s of spiele) {
		if (!s.beendet || s.gestrichen) continue;
		if (dq.get(s.heim) === 'annullieren' || dq.get(s.gast) === 'annullieren') continue;
		const h = z.get(s.heim);
		const g = z.get(s.gast);
		if (!h || !g) continue;
		h.spiele++;
		g.spiele++;
		h.tore += s.toreHeim;
		h.gegentore += s.toreGast;
		g.tore += s.toreGast;
		g.gegentore += s.toreHeim;
		if (s.toreHeim > s.toreGast) {
			h.siege++;
			g.niederlagen++;
			h.punkte += 3;
		} else if (s.toreHeim < s.toreGast) {
			g.siege++;
			h.niederlagen++;
			g.punkte += 3;
		} else {
			h.unentschieden++;
			g.unentschieden++;
			h.punkte++;
			g.punkte++;
		}
	}
	const zeilen = [...z.values()];
	for (const r of zeilen) {
		r.differenz = r.tore - r.gegentore;
		if (dq.has(r.mannschaft)) r.disqualifiziert = true;
	}
	return zeilen.sort((a, b) => Number(!!a.disqualifiziert) - Number(!!b.disqualifiziert) || b.punkte - a.punkte || b.differenz - a.differenz || b.tore - a.tore);
}
