import { describe, expect, it } from 'vitest';
import { jederGegenJeden } from './spielplan';
import { tabelle, type Ergebnis } from './tabelle';
import { dauer, hhmm, planeZeitplan, uhrzeit, type ZEingabe, type ZGruppe, type ZSpiel } from './zeitplan';

const schluessel = (a: number, b: number) => [a, b].sort((x, y) => x - y).join('-');

describe('Spielplan Jeder gegen Jeden', () => {
	for (const n of [3, 4, 5, 6]) {
		it(`${n} Mannschaften: jede Paarung genau einmal`, () => {
			const ids = Array.from({ length: n }, (_, i) => i + 1);
			const p = jederGegenJeden(ids);
			expect(p).toHaveLength((n * (n - 1)) / 2);
			expect(new Set(p.map((x) => schluessel(x.heim, x.gast))).size).toBe(p.length);
			expect(p.every((x) => x.heim !== x.gast)).toBe(true);
		});
	}
	it('2 Mannschaften spielen dreimal gegeneinander', () => {
		expect(jederGegenJeden([7, 9])).toEqual([
			{ heim: 7, gast: 9 },
			{ heim: 9, gast: 7 },
			{ heim: 7, gast: 9 }
		]);
	});
	it('weniger als 2 Mannschaften: keine Spiele', () => {
		expect(jederGegenJeden([1])).toEqual([]);
	});
});

describe('Tabelle', () => {
	// Schüler B, 1. Runde ASVÖ-Cup 2026 (aus der Excel-Mappe, nur Mannschaftsnamen)
	const [H1, H2, D2, D3, M1, M2] = [1, 2, 3, 4, 5, 6];
	const s = (heim: number, gast: number, th: number, tg: number): Ergebnis => ({ heim, gast, toreHeim: th, toreGast: tg, beendet: true });
	const spiele = [
		s(H1, H2, 2, 0), s(M1, M2, 3, 0), s(D2, D3, 3, 1), s(H1, M2, 1, 1), s(D2, H2, 3, 2),
		s(M1, D3, 1, 0), s(M2, H2, 1, 0), s(H1, D3, 3, 0), s(M1, D2, 7, 1), s(D3, M2, 0, 2),
		s(M1, H2, 3, 0), s(H1, D2, 1, 0), s(D3, H2, 2, 2), s(D2, M2, 1, 1), s(H1, M1, 1, 1)
	];

	it('stimmt mit dem Excel-Zwischenstand überein', () => {
		const t = tabelle([H1, H2, D2, D3, M1, M2], spiele);
		expect(t.map((z) => [z.mannschaft, z.punkte, z.tore, z.gegentore])).toEqual([
			[M1, 13, 15, 2],
			[H1, 11, 8, 2],
			[M2, 8, 5, 5],
			[D2, 7, 8, 12],
			[H2, 1, 4, 11],
			[D3, 1, 3, 11]
		]);
	});
	it('gestrichene und offene Spiele zählen nicht', () => {
		const t = tabelle([1, 2], [{ ...s(1, 2, 5, 0), gestrichen: true }, { ...s(1, 2, 3, 0), beendet: false }]);
		expect(t.every((z) => z.spiele === 0 && z.punkte === 0)).toBe(true);
	});
});

describe('Zeitplan', () => {
	const gruppe = (id: number, reihenfolge: number, extra: Partial<ZGruppe> = {}): ZGruppe => ({
		id, reihenfolge, halbzeit: 5, halbzeitpause: 2, pauseNachSpiel: 2, feld: 'auto', zyklus: null, ...extra
	});
	let sid = 0;
	const spieleFuer = (g: number, teams: number[]): ZSpiel[] =>
		jederGegenJeden(teams).map((p, i) => ({ id: ++sid, gruppeId: g, nr: i + 1, heim: p.heim, gast: p.gast }));

	const eingabe = (felder: number, gruppen: ZGruppe[], spiele: ZSpiel[], extra: Partial<ZEingabe> = {}): ZEingabe => ({
		beginn: hhmm('09:00'), felder, pauseGruppenwechsel: 5, pausen: [], gruppen, spiele, ...extra
	});

	function pruefe(e: ZEingabe) {
		const r = planeZeitplan(e);
		const g = new Map(e.gruppen.map((x) => [x.id, x]));
		const liste = e.spiele.map((s) => {
			const p = r.spiele.get(s.id)!;
			return { ...s, ...p, ende: p.start + dauer(g.get(s.gruppeId)!) };
		});
		// keine Überschneidung auf einem Feld und keine Mannschaft doppelt
		for (const a of liste)
			for (const b of liste) {
				if (a.id >= b.id) continue;
				const ueber = a.start < b.ende && b.start < a.ende;
				if (!ueber) continue;
				expect(a.feld === b.feld, `Feld doppelt belegt: ${a.id}/${b.id}`).toBe(false);
				expect([a.heim, a.gast].some((t) => t === b.heim || t === b.gast), `Mannschaft doppelt: ${a.id}/${b.id}`).toBe(false);
			}
		return { r, liste };
	}

	it('eine Gruppe pro Feld, kein Team doppelt, Pausenblock frei', () => {
		const gruppen = [gruppe(1, 0), gruppe(2, 1), gruppe(3, 2)];
		const spiele = [...spieleFuer(1, [1, 2, 3, 4]), ...spieleFuer(2, [11, 12, 13, 14, 15]), ...spieleFuer(3, [21, 22, 23])];
		const pause = { beginn: hhmm('10:00'), dauer: 30 };
		const { r, liste } = pruefe(eingabe(2, gruppen, spiele, { pausen: [pause] }));
		for (const G of gruppen) expect(new Set(liste.filter((s) => s.gruppeId === G.id).map((s) => s.feld)).size).toBe(1);
		for (const s of liste) expect(s.start < pause.beginn + pause.dauer && s.ende > pause.beginn).toBe(false);
		expect(r.feldJeGruppe.size).toBe(3);
	});

	it('fest gewähltes Feld wird eingehalten', () => {
		const gruppen = [gruppe(1, 0, { feld: 2 }), gruppe(2, 1)];
		const { liste } = pruefe(eingabe(2, gruppen, [...spieleFuer(1, [1, 2, 3]), ...spieleFuer(2, [4, 5, 6])]));
		expect(liste.filter((s) => s.gruppeId === 1).every((s) => s.feld === 2)).toBe(true);
	});

	it('kleine Gruppen im Wechsel geben mehr Pause', () => {
		const ohne = [gruppe(1, 0), gruppe(2, 1)];
		const mit = [gruppe(1, 0, { zyklus: 'J' }), gruppe(2, 1, { zyklus: 'J' })];
		const sp = [...spieleFuer(1, [1, 2, 3]), ...spieleFuer(2, [4, 5, 6])];
		const kuerzestePause = (l: { heim: number; gast: number; start: number; ende: number }[]) => {
			let min = Infinity;
			for (const t of [1, 2, 3, 4, 5, 6]) {
				const s = l.filter((x) => x.heim === t || x.gast === t).sort((a, b) => a.start - b.start);
				for (let i = 1; i < s.length; i++) min = Math.min(min, s[i].start - s[i - 1].ende);
			}
			return min;
		};
		const a = pruefe(eingabe(1, ohne, sp)).liste;
		const b = pruefe(eingabe(1, mit, sp)).liste;
		expect(kuerzestePause(b)).toBeGreaterThan(kuerzestePause(a));
		// im Wechsel: abwechselnd Gruppe 1 und 2
		const folge = [...b].sort((x, y) => x.start - y.start).map((x) => x.gruppeId);
		expect(folge).toEqual([1, 2, 1, 2, 1, 2]);
	});

	it('Uhrzeit-Hilfen', () => {
		expect(hhmm('09:05')).toBe(545);
		expect(uhrzeit(545)).toBe('09:05');
		expect(uhrzeit(1445)).toBe('00:05');
	});
});

describe('Tabelle mit Disqualifikation', () => {
	// 1 schlägt 2 (3:1), 3 schlägt 1 (2:0), 2 gegen 3 offen
	const spiele: Ergebnis[] = [
		{ heim: 1, gast: 2, toreHeim: 3, toreGast: 1, beendet: true },
		{ heim: 3, gast: 1, toreHeim: 2, toreGast: 0, beendet: true }
	];
	it('annullieren: Spiele der Mannschaft zählen für niemanden, sie steht am Ende', () => {
		const t = tabelle([1, 2, 3], spiele, new Map([[3, 'annullieren']]));
		expect(t.map((z) => z.mannschaft)).toEqual([1, 2, 3]);
		expect(t[0]).toMatchObject({ mannschaft: 1, spiele: 1, punkte: 3, tore: 3, gegentore: 1 });
		expect(t[2]).toMatchObject({ mannschaft: 3, spiele: 0, punkte: 0, disqualifiziert: true });
	});
	it('wo: gespielte Spiele zählen weiter, Mannschaft trotzdem am Ende', () => {
		const t = tabelle([1, 2, 3], [...spiele, { heim: 2, gast: 3, toreHeim: 5, toreGast: 0, beendet: true }], new Map([[3, 'wo']]));
		expect(t[2]).toMatchObject({ mannschaft: 3, punkte: 3, disqualifiziert: true });
		expect(t.find((z) => z.mannschaft === 1)).toMatchObject({ punkte: 3, spiele: 2 });
		expect(t.find((z) => z.mannschaft === 2)).toMatchObject({ punkte: 3, tore: 6 });
	});
});
