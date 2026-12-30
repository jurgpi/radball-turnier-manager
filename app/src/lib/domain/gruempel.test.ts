import { describe, expect, it } from 'vitest';
import { ablaufBerechnen, tagesMinuten } from './ablauf.ts';
import { planeGruempel, type KGruppe, type KSpiel } from './gruempel.ts';
import { ergebnisText, platzVon, quelleText, rangEindeutig, sieger, vorlage, type Modus, type VQuelle } from './ko.ts';
import { jederGegenJeden } from './spielplan.ts';
import { tabelle } from './tabelle.ts';
import { anzeige, ablaufZeitpunkt, phasenName } from './uhr.ts';
import { dauer, hhmm } from './zeitplan.ts';

/** Turnier wie am Aushang 2026: C mit 4 Gruppen, B mit 2, A mit 1, je 4 Mannschaften. */
function turnier(felder = 1) {
	let gid = 0, sid = 0, tid = 0;
	const gruppen: KGruppe[] = [];
	const spiele: (KSpiel & { bez?: string })[] = [];
	const g = (kategorie: string, fruehestens: string | null): KGruppe => {
		const x: KGruppe = { id: ++gid, reihenfolge: gid, halbzeit: 5, halbzeitpause: 0, halbzeiten: 1, pauseNachSpiel: 2, feld: 'auto', kategorie, fruehestens: fruehestens ? hhmm(fruehestens) : null };
		gruppen.push(x);
		return x;
	};
	for (const [k, n, ab, modus] of [['C', 4, null, 'viertelfinale'], ['B', 2, '18:30', 'platzierung'], ['A', 1, '19:30', 'halbfinale']] as [string, number, string | null, Modus][]) {
		const gs = Array.from({ length: n }, () => g(k, ab));
		for (const x of gs) jederGegenJeden([++tid, ++tid, ++tid, ++tid]).forEach((p, i) => spiele.push({ id: ++sid, gruppeId: x.id, nr: i + 1, ...p, nach: [], finale: false }));
		const ko = g(k, ab);
		const basis = sid;
		vorlage(modus, gs.map(() => 4))!.forEach((v, i) => {
			const nach = (q: VQuelle) => ('g' in q ? spiele.filter((s) => s.gruppeId === gs[q.g].id).map((s) => s.id) : [basis + 1 + ('s' in q ? q.s : q.v)]);
			const id = ++sid;
			spiele.push({ id, gruppeId: ko.id, nr: i + 1, heim: -2 * id, gast: -2 * id - 1, nach: [...nach(v.heim), ...nach(v.gast)], finale: platzVon(v.bezeichnung) === 1, bez: v.bezeichnung });
		});
	}
	return { gruppen, spiele, plan: planeGruempel({ beginn: hhmm('17:00'), felder, pausen: [], gruppen, spiele }) };
}

describe('Grümpelturnier: Zeitplan', () => {
	it('58 Spiele wie am Aushang, letztes Spiel um 23:39', () => {
		const { spiele, plan } = turnier();
		expect(spiele).toHaveLength(58);
		const starts = [...plan.values()].map((p) => p.start).sort((a, b) => a - b);
		expect(starts[0]).toBe(hhmm('17:00'));
		expect(starts.at(-1)).toBe(hhmm('23:39'));
		starts.forEach((s, i) => expect(s).toBe(hhmm('17:00') + 7 * i)); // lückenlos
	});
	it.each([1, 2])('Regeln bei %i Feld(ern): Reihenfolge, Startzeiten, keine Doppelspiele, Finali am Schluss', (felder) => {
		const { gruppen, spiele, plan } = turnier(felder);
		const ende = (id: number) => plan.get(id)!.start + 5;
		for (const s of spiele) {
			const g = gruppen.find((x) => x.id === s.gruppeId)!;
			const p = plan.get(s.id)!;
			expect(p.start).toBeGreaterThanOrEqual(g.fruehestens ?? 0);
			for (const n of s.nach) expect(p.start).toBeGreaterThanOrEqual(ende(n) + 2);
			for (const o of spiele)
				if (o !== s && (plan.get(o.id)!.feld === p.feld || [o.heim, o.gast].some((m) => m === s.heim || m === s.gast)))
					expect(Math.abs(plan.get(o.id)!.start - p.start)).toBeGreaterThanOrEqual(7);
		}
		const sortiert = [...spiele].sort((a, b) => plan.get(a.id)!.start - plan.get(b.id)!.start);
		expect(sortiert.slice(-3).every((s) => s.finale)).toBe(true);
	});
	it('auf einem Feld spielt nie jemand zweimal direkt hintereinander', () => {
		const { spiele, plan } = turnier();
		const r = [...spiele].sort((a, b) => plan.get(a.id)!.start - plan.get(b.id)!.start);
		for (let i = 1; i < r.length; i++) expect([r[i].heim, r[i].gast].some((m) => m === r[i - 1].heim || m === r[i - 1].gast)).toBe(false);
	});
	it('Prognose ergibt ohne Verspätung genau den Plan', () => {
		for (const f of [1, 2]) {
			const { gruppen, spiele, plan } = turnier(f);
			const felder = Array.from({ length: f }, (_, i) =>
				spiele.filter((s) => plan.get(s.id)!.feld === i + 1).map((s) => ({ ...s, fix: undefined, plan: plan.get(s.id)!.start })).sort((a, b) => a.plan - b.plan)
			);
			const a = ablaufBerechnen({ beginn: hhmm('17:00'), pauseGruppenwechsel: 0, pausen: [], gruppen, felder, nichtVorPlan: true });
			for (const s of spiele) expect(a.get(s.id)!.start).toBe(plan.get(s.id)!.start);
		}
	});
});

describe('Grümpelturnier: Finalrunde', () => {
	it('Vorlagen passen nur zu ihrer Gruppenzahl', () => {
		expect(vorlage('viertelfinale', [4, 4, 4, 4])).toHaveLength(8);
		expect(vorlage('viertelfinale', [4, 4])).toHaveLength(8);
		expect(vorlage('halbfinale', [4])).toHaveLength(4);
		expect(vorlage('halbfinale', [3, 4])).toHaveLength(4);
		expect(vorlage('platzierung', [4, 4])!.map((s) => s.bezeichnung)).toEqual(['Spiel um Platz 7', 'Spiel um Platz 5', 'Spiel um Platz 3', 'Finale']);
		expect(vorlage('viertelfinale', [4, 4, 4])).toBeNull();
		expect(vorlage('halbfinale', [3])).toBeNull();
		expect(vorlage('platzierung', [0, 0])).toBeNull();
	});
	it('jede Mannschaft kommt in der ersten K.-o.-Runde höchstens einmal vor', () => {
		for (const [m, gr] of [['viertelfinale', [4, 4, 4, 4]], ['viertelfinale', [4, 4]], ['halbfinale', [4]], ['halbfinale', [4, 4]], ['platzierung', [4, 4]], ['platzierung', [4]]] as [Modus, number[]][]) {
			const q = vorlage(m, gr)!.flatMap((s) => [s.heim, s.gast]).filter((x) => 'g' in x).map((x) => JSON.stringify(x));
			expect(new Set(q).size).toBe(q.length);
		}
	});
	it('Sieger: Tore, sonst 4-Meter-Schießen', () => {
		const e = (toreHeim: number, toreGast: number, viererHeim: number | null = null, viererGast: number | null = null) => ({ toreHeim, toreGast, viererHeim, viererGast });
		expect(sieger(e(2, 1))).toBe('heim');
		expect(sieger(e(1, 1))).toBeNull();
		expect(sieger(e(1, 1, 2, 3))).toBe('gast');
		expect(ergebnisText({ ...e(1, 1, 2, 3), entscheidung: '4m' })).toBe('1 : 1 (2 : 3 n. 4 m)');
		expect(ergebnisText({ ...e(2, 1), entscheidung: 'gg' })).toBe('2 : 1 n. GG');
	});
	it('Platzhalter', () => {
		expect(quelleText('G:5:2', () => 'C1', () => undefined)).toBe('2. C1');
		expect(quelleText('V:9', () => undefined, () => 'Halbfinale 2')).toBe('Verlierer HF 2');
		expect(quelleText(null, () => undefined, () => undefined)).toBe('offen');
	});
	it('völliger Gleichstand wird nicht automatisch entschieden', () => {
		const s = (heim: number, gast: number, toreHeim: number, toreGast: number) => ({ heim, gast, toreHeim, toreGast, beendet: true });
		const z = tabelle([1, 2, 3], [s(1, 2, 1, 1), s(1, 3, 2, 0), s(2, 3, 2, 0)]);
		expect(rangEindeutig(z, 1)).toBeNull();
		expect(rangEindeutig(z, 2)).toBeNull();
		expect(rangEindeutig(z, 3)).toBe(3);
	});
});

describe('Grümpelturnier: Uhr', () => {
	const u = { phase: 'h1' as const, gelaufenMs: 0, laeuftSeit: 0, pauseSeit: null, halbzeitMin: 5, pauseMin: 0, ggMin: 3 };
	it('Golden Goal hat eine eigene Dauer, im 4-Meter-Schießen steht die Uhr', () => {
		expect(ablaufZeitpunkt(u)).toBe(300_000);
		expect(ablaufZeitpunkt({ ...u, phase: 'gg' })).toBe(180_000);
		expect(ablaufZeitpunkt({ ...u, phase: '4m' })).toBeNull();
		expect(anzeige({ ...u, phase: '4m' }, 0).laeuft).toBe(false);
		expect(phasenName({ phase: 'h1', halbzeiten: 1 })).toBe('Spielzeit');
		expect(phasenName({ phase: 'h1', halbzeiten: 2 })).toBe('1. Halbzeit');
	});
	it('Spieldauer ohne Halbzeitpause', () => {
		expect(dauer({ halbzeit: 5, halbzeitpause: 2, halbzeiten: 1 })).toBe(5);
		expect(dauer({ halbzeit: 5, halbzeitpause: 2 })).toBe(12);
	});
	it('nach Mitternacht wird weitergezählt, beim Cup am Vormittag nicht', () => {
		const t = Date.UTC(2026, 11, 28, 23, 10); // 00:10 in Wien
		expect(tagesMinuten(t, hhmm('17:00'))).toBe(1450);
		expect(tagesMinuten(t, hhmm('09:00'))).toBe(10);
	});
});
