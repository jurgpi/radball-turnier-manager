// Gesamtwertung über mehrere Runden (ASVÖ-Cup):
// Punkte (3/1/0) und Tore einer Gruppe werden über die Runden zusammengezählt – solange die Gruppe gleich bleibt.
// Wird sie neu zusammengesetzt (andere Mannschaften), beginnt die Wertung neu; die alte Wertung bleibt sichtbar,
// zählt aber nicht mehr zur Gesamtwertung.

export type GGruppe = { id: number; name: string; mannschaften: number[] };
export type GRunde = { nr: number; gruppen: GGruppe[] };

const gleicheMannschaften = (a: number[], b: number[]) => a.length === b.length && [...a].sort((x, y) => x - y).every((m, i) => m === [...b].sort((x, y) => x - y)[i]);
const gleicherName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Welche Gruppen (aus welchen Runden) zählen zur Gesamtwertung der Gruppe `gruppe` in Runde `rundeNr`?
 * Rückgabe: Gruppen-Ids von der ältesten zur aktuellen, mindestens die aktuelle.
 */
export function wertungsKette(gruppe: GGruppe, rundeNr: number, runden: GRunde[]): { gruppenIds: number[]; abRunde: number; neu: boolean } {
	const frueher = runden.filter((r) => r.nr < rundeNr).sort((a, b) => b.nr - a.nr);
	const ids = [gruppe.id];
	let abRunde = rundeNr;
	for (const r of frueher) {
		const g = r.gruppen.find((x) => gleicherName(x.name, gruppe.name));
		if (!g || !gleicheMannschaften(g.mannschaften, gruppe.mannschaften)) break;
		ids.unshift(g.id);
		abRunde = r.nr;
	}
	// „neu“: es gab in der Vorrunde eine gleichnamige Gruppe, aber mit anderen Mannschaften
	const vorrunde = frueher[0];
	const neu = abRunde === rundeNr && !!vorrunde?.gruppen.some((x) => gleicherName(x.name, gruppe.name));
	return { gruppenIds: ids, abRunde, neu };
}
