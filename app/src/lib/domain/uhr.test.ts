import { describe, expect, it } from 'vitest';
import { ablaufZeitpunkt, anzeige, gelaufen, mmss, pausenRest, restzeit, type UhrStand } from './uhr';

const basis: UhrStand = { phase: 'h1', gelaufenMs: 0, laeuftSeit: null, pauseSeit: null, halbzeitMin: 5, pauseMin: 2 };

describe('Spieluhr', () => {
	it('läuft vom Startzeitpunkt an herunter', () => {
		const s = { ...basis, laeuftSeit: 1_000_000 };
		expect(restzeit(s, 1_000_000 + 61_000)).toBe(5 * 60_000 - 61_000);
		expect(anzeige(s, 1_000_000 + 61_000).text).toBe('03:59');
	});
	it('angehalten bleibt die Zeit stehen', () => {
		const s = { ...basis, gelaufenMs: 120_000 };
		expect(gelaufen(s, 9_999_999)).toBe(120_000);
		expect(anzeige(s, 9_999_999)).toMatchObject({ text: '03:00', laeuft: false });
	});
	it('Ablaufzeitpunkt berücksichtigt schon gelaufene Zeit', () => {
		const s = { ...basis, gelaufenMs: 60_000, laeuftSeit: 500 };
		expect(ablaufZeitpunkt(s)).toBe(500 + 4 * 60_000);
		expect(ablaufZeitpunkt({ ...s, laeuftSeit: null })).toBeNull();
	});
	it('Restzeit wird nie negativ', () => {
		expect(restzeit({ ...basis, laeuftSeit: 0 }, 10 * 60_000)).toBe(0);
		expect(mmss(-5)).toBe('00:00');
	});
	it('Halbzeitpause zählt herunter', () => {
		const s: UhrStand = { ...basis, phase: 'hp', pauseSeit: 10_000 };
		expect(pausenRest(s, 10_000 + 30_000)).toBe(90_000);
		expect(anzeige(s, 10_000 + 30_000)).toMatchObject({ art: 'pause', text: '01:30' });
	});
	it('Sekunden werden aufgerundet (00:01 bis zum Ende)', () => {
		expect(mmss(500)).toBe('00:01');
		expect(mmss(60_000)).toBe('01:00');
	});
});
