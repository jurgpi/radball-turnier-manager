import { describe, expect, it } from 'vitest';
import { wertungsKette, type GRunde } from './gesamt.ts';

const runden: GRunde[] = [
	{ nr: 1, gruppen: [{ id: 11, name: 'Schüler D', mannschaften: [1, 2, 3] }, { id: 12, name: 'Schüler C1', mannschaften: [4, 5, 6] }] },
	{ nr: 2, gruppen: [{ id: 21, name: 'Schüler D', mannschaften: [3, 1, 2] }, { id: 22, name: 'Schüler C1', mannschaften: [4, 5, 7] }] },
	{ nr: 3, gruppen: [{ id: 31, name: 'Schüler D', mannschaften: [1, 2, 3] }, { id: 32, name: 'Schüler C1', mannschaften: [4, 5, 7] }, { id: 33, name: 'Jugend', mannschaften: [8, 9] }] }
];

describe('Gesamtwertung über Runden', () => {
	it('gleiche Gruppe über alle Runden: alle Runden zählen (Reihenfolge der Mannschaften egal)', () => {
		expect(wertungsKette(runden[2].gruppen[0], 3, runden)).toEqual({ gruppenIds: [11, 21, 31], abRunde: 1, neu: false });
	});
	it('neu zusammengesetzt in Runde 2: Wertung beginnt dort neu, Runde 1 zählt nicht', () => {
		expect(wertungsKette(runden[2].gruppen[1], 3, runden)).toEqual({ gruppenIds: [22, 32], abRunde: 2, neu: false });
		expect(wertungsKette(runden[1].gruppen[1], 2, runden)).toEqual({ gruppenIds: [22], abRunde: 2, neu: true });
	});
	it('Gruppe gibt es erst ab dieser Runde: nur diese Runde, nicht „neu zusammengesetzt“', () => {
		expect(wertungsKette(runden[2].gruppen[2], 3, runden)).toEqual({ gruppenIds: [33], abRunde: 3, neu: false });
	});
	it('erste Runde: nur sie selbst', () => {
		expect(wertungsKette(runden[0].gruppen[0], 1, runden)).toEqual({ gruppenIds: [11], abRunde: 1, neu: false });
	});
});
