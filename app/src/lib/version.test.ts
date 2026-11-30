import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AENDERUNGEN } from './aenderungen.ts';
import { VERSION } from './version.ts';

const paket = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };
const teile = (v: string) => v.split('.').map(Number);

describe('Versionierung', () => {
	it('package.json und der neueste Eintrag der Änderungsliste passen zusammen', () => {
		expect(AENDERUNGEN[0].version).toBe(paket.version);
		expect(VERSION.nummer).toBe(paket.version);
	});
	it('Änderungsliste: gültige Nummern, absteigend, keine doppelt', () => {
		const nummern = AENDERUNGEN.map((a) => a.version);
		for (const n of nummern) expect(n).toMatch(/^\d+\.\d+\.\d+$/);
		expect(new Set(nummern).size).toBe(nummern.length);
		for (let i = 1; i < nummern.length; i++) {
			const [a, b] = [teile(nummern[i - 1]), teile(nummern[i])];
			const groesser = a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
			expect(groesser, `${nummern[i - 1]} vor ${nummern[i]}`).toBeGreaterThan(0);
		}
		for (const a of AENDERUNGEN) expect(a.punkte.length).toBeGreaterThan(0);
	});
});
