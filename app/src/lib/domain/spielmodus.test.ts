import { describe, expect, it } from 'vitest';
import { spielmodusText } from './spielmodus.ts';

const g = (name: string, mannschaften = 4) => ({ name, mannschaften, spiele: (mannschaften * (mannschaften - 1)) / 2 });

/** Geschützte Leerzeichen (kein Umbruch in „1. C1“) für den Vergleich vereinfachen. */
const text = (...x: Parameters<typeof spielmodusText>) => spielmodusText(...x).replaceAll('\u00a0', ' ');

describe('Spielmodus für das Gruppen-Plakat', () => {
	it('Viertelfinale mit vier Gruppen', () => {
		expect(text(['C1', 'C2', 'C3', 'C4'].map((n) => g(n)), 'viertelfinale')).toBe(
			'Vier Gruppen (C1 bis C4) mit je vier Mannschaften, jeder gegen jeden: 24 Spiele. Danach Viertelfinale (1. C1 – 2. C2, 1. C2 – 2. C1, 1. C3 – 2. C4, 1. C4 – 2. C3), Halbfinale, Spiel um Platz 3 und Finale. Die Verlierer der Viertelfinali scheiden aus.'
		);
	});
	it('Platzierungsspiele und Halbfinale', () => {
		expect(text([g('B1'), g('B2')], 'platzierung')).toContain('Spiel um Platz 7 (4. B1 – 4. B2), Spiel um Platz 5 (3. B1 – 3. B2)');
		expect(text([g('A')], 'halbfinale')).toBe('Vier Mannschaften, jeder gegen jeden: 6 Spiele. Danach Halbfinale (1. A – 4. A, 2. A – 3. A), Spiel um Platz 3 der Verlierer und Finale der Sieger.');
	});
	it('nennt keine Finalrunde, wenn der Modus nicht passt', () => {
		expect(text([g('D1', 3), g('D2', 4), g('D3', 4)], 'halbfinale')).toBe('Drei Gruppen (D1 bis D3) mit drei, vier und vier Mannschaften, jeder gegen jeden: 15 Spiele.');
	});
});
