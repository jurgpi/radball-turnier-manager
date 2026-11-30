import { describe, expect, it } from 'vitest';
import { ablaufBerechnen, minutenWien, type AEingabe, type ASpiel } from './ablauf.ts';
import { jederGegenJeden } from './spielplan.ts';
import { dauer, hhmm, planeZeitplan, type ZGruppe, type ZSpiel } from './zeitplan.ts';

const gruppe = (id: number, reihenfolge: number, extra: Partial<ZGruppe> = {}): ZGruppe => ({
	id, reihenfolge, halbzeit: 5, halbzeitpause: 2, pauseNachSpiel: 2, feld: 'auto', zyklus: null, ...extra
});
let sid = 0;
const spieleFuer = (g: number, teams: number[]): ZSpiel[] =>
	jederGegenJeden(teams).map((p, i) => ({ id: ++sid, gruppeId: g, nr: i + 1, heim: p.heim, gast: p.gast }));

/** Plan mit dem Zeitplaner erstellen und als Felder-Reihenfolge für den Ablauf aufbereiten. */
function geplant(felder: number, gruppen: ZGruppe[], spiele: ZSpiel[], pausen = [{ beginn: hhmm('10:00'), dauer: 30 }]) {
	const basis = { beginn: hhmm('09:00'), pauseGruppenwechsel: 5, pausen };
	const p = planeZeitplan({ ...basis, felder, gruppen, spiele });
	const liste: (ASpiel & { feld: number })[] = spiele.map((s) => ({ ...s, plan: p.spiele.get(s.id)!.start, feld: p.spiele.get(s.id)!.feld }));
	const reihen = Array.from({ length: felder }, (_, f) => liste.filter((s) => s.feld === f + 1).sort((a, b) => a.plan - b.plan));
	const eingabe = (r: ASpiel[][], nichtVorPlan: boolean): AEingabe => ({ ...basis, gruppen, felder: r, nichtVorPlan });
	return { liste, reihen, eingabe };
}

describe('Ablauf', () => {
	const gruppen = [gruppe(1, 0), gruppe(2, 1), gruppe(3, 2, { halbzeit: 6 })];
	const spiele = () => [...spieleFuer(1, [1, 2, 3, 4]), ...spieleFuer(2, [11, 12, 13, 14, 15]), ...spieleFuer(3, [21, 22, 23])];

	it('ergibt bei unveränderter Reihenfolge genau den Plan', () => {
		for (const felder of [1, 2]) {
			const { liste, reihen, eingabe } = geplant(felder, gruppen, spiele());
			const a = ablaufBerechnen(eingabe(reihen, false));
			for (const s of liste) expect(a.get(s.id)!.start, `Spiel ${s.id}`).toBe(s.plan);
		}
	});

	it('Verspätung schiebt die folgenden Spiele, aber nie vor den Plan', () => {
		const { reihen, eingabe } = geplant(1, gruppen, spiele(), []);
		const [erstes, zweites, drittes] = reihen[0];
		// erstes Spiel 7 Minuten zu spät angepfiffen
		const d = dauer(gruppen[0]);
		reihen[0][0] = { ...erstes, ist: { start: erstes.plan + 7, ende: erstes.plan + 7 + d } };
		const a = ablaufBerechnen(eingabe(reihen, true));
		expect(a.get(zweites.id)!.start).toBe(zweites.plan + 7);
		expect(a.get(drittes.id)!.start).toBe(drittes.plan + 7);
		// zu früh fertig: Folgespiele bleiben beim Plan
		reihen[0][0] = { ...erstes, ist: { start: erstes.plan, ende: erstes.plan + d - 3 } };
		const b = ablaufBerechnen(eingabe(reihen, true));
		expect(b.get(zweites.id)!.start).toBe(zweites.plan);
	});

	it('feste Pause fängt Verspätung auf', () => {
		// Spiele 9:00, 9:14, 9:28 (Ende 9:40); das nächste passt nicht mehr vor die Pause 9:45 → Lücke vor der Pause
		const { reihen, eingabe } = geplant(1, [gruppe(1, 0)], spieleFuer(1, [1, 2, 3, 4, 5]), [{ beginn: hhmm('09:45'), dauer: 30 }]);
		const nachPause = reihen[0].find((s) => s.plan >= hhmm('10:15'))!;
		const vorher = reihen[0][0];
		reihen[0][0] = { ...vorher, ist: { start: vorher.plan + 5, ende: vorher.plan + 5 + dauer(gruppe(1, 0)) } };
		const a = ablaufBerechnen(eingabe(reihen, true));
		expect(a.get(nachPause.id)!.start).toBe(nachPause.plan);
		for (const [, z] of a) expect(z.start < hhmm('10:15') && z.ende > hhmm('09:45')).toBe(false);
	});

	it('Verschieben hält Erholung der Mannschaften ein', () => {
		const { reihen, eingabe } = geplant(1, [gruppe(1, 0)], spieleFuer(1, [1, 2, 3, 4]), []);
		// zwei Spiele mit gemeinsamer Mannschaft direkt hintereinander legen
		const r = reihen[0];
		const a0 = r[0];
		const i = r.findIndex((s, k) => k > 1 && [s.heim, s.gast].some((m) => m === a0.heim || m === a0.gast));
		const neu = [a0, r[i], ...r.filter((_, k) => k !== 0 && k !== i)];
		const a = ablaufBerechnen(eingabe([neu], false));
		const e0 = a.get(a0.id)!;
		const e1 = a.get(r[i].id)!;
		expect(e1.start - e0.ende).toBeGreaterThanOrEqual(2);
		// keine Überschneidung auf dem Feld
		const z = neu.map((s) => a.get(s.id)!);
		for (let k = 1; k < z.length; k++) expect(z[k].start).toBeGreaterThanOrEqual(z[k - 1].ende);
	});

	it('Minuten in Wiener Zeit', () => {
		expect(minutenWien(Date.UTC(2026, 10, 28, 8, 30))).toBe(9 * 60 + 30); // Winterzeit UTC+1
		expect(minutenWien(Date.UTC(2026, 6, 1, 8, 30, 30))).toBe(10 * 60 + 30.5); // Sommerzeit UTC+2
	});
});
