// Beispieldaten für eine leere Datenbank (wie im Mockup). Nur Vereins- und Mannschaftsnamen, keine Personen.
// Abschalten mit SEED_DEMO=0.
import { schema as t } from './db';
import type { getDb } from './db';

type Db = Awaited<ReturnType<typeof getDb>>;

const kurz = (n: string) => n.replace('Dornbirn', 'D´birn').replace('Mosnang', 'Mo');

export async function seedDemo(db: Db) {
	const vorhanden = await db.select({ id: t.bewerb.id }).from(t.bewerb).limit(1);
	if (vorhanden.length) return;

	const [b] = await db.insert(t.bewerb).values({ name: 'ASVÖ-Cup 2026', veranstalter: 'Vorarlberger Radsportverband' }).returning();
	await db.insert(t.runde).values([
		{ bewerbId: b.id, nr: 1, ort: 'Höchst', datum: '2026-10-10' },
		{ bewerbId: b.id, nr: 2, ort: 'Mosnang', datum: '2026-11-07' }
	]);
	const [r] = await db
		.insert(t.runde)
		.values({ bewerbId: b.id, nr: 3, ort: 'Dornbirn', datum: '2026-11-28', beginn: '09:00', felder: 1, pauseGruppenwechsel: 5 })
		.returning();
	await db.insert(t.pausenblock).values({ rundeId: r.id, bezeichnung: 'Mittagspause', beginn: '12:00', dauer: 30 });

	const gruppen: { name: string; halbzeit: number; halbzeitpause: number; pauseNachSpiel: number; zyklus?: string; teams: string[] }[] = [
		{ name: 'Schüler D', halbzeit: 5, halbzeitpause: 2, pauseNachSpiel: 2, teams: ['Höchst 4', 'Dornbirn 6', 'Sulz 2', 'Mosnang 3'] },
		{ name: 'Schüler C1', halbzeit: 5, halbzeitpause: 2, pauseNachSpiel: 2, teams: ['Dornbirn 5', 'Höchst 1', 'Mosnang 2', 'Mosnang 1', 'Dornbirn 4'] },
		{ name: 'Schüler C2', halbzeit: 5, halbzeitpause: 2, pauseNachSpiel: 2, teams: ['Höchst 3', 'Sulz 1', 'Dornbirn 7', 'Höchst 5'] },
		{ name: 'Schüler B', halbzeit: 5, halbzeitpause: 2, pauseNachSpiel: 2, teams: ['Mosnang 1', 'Höchst 1', 'Mosnang 2', 'Dornbirn 2', 'Höchst 2', 'Dornbirn 3'] },
		{ name: 'Jugend', halbzeit: 6, halbzeitpause: 3, pauseNachSpiel: 3, zyklus: 'JJ', teams: ['Höchst 1', 'Dornbirn 1', 'Mosnang 1'] },
		{ name: 'Junioren', halbzeit: 6, halbzeitpause: 3, pauseNachSpiel: 3, zyklus: 'JJ', teams: ['Höchst 1', 'Dornbirn 1', 'Mosnang 1'] }
	];
	for (let i = 0; i < gruppen.length; i++) {
		const g = gruppen[i];
		const [gr] = await db
			.insert(t.gruppe)
			.values({ rundeId: r.id, name: g.name, reihenfolge: i, halbzeit: g.halbzeit, halbzeitpause: g.halbzeitpause, pauseNachSpiel: g.pauseNachSpiel, zyklus: g.zyklus ?? null })
			.returning();
		const ms = await db
			.insert(t.mannschaft)
			.values(g.teams.map((n) => ({ bewerbId: b.id, name: n, kurz: kurz(n) })))
			.returning();
		await db.insert(t.gruppeMannschaft).values(ms.map((m) => ({ gruppeId: gr.id, mannschaftId: m.id })));
	}
	await db.insert(t.benutzer).values({ name: 'Vereinsadmin', email: 'admin@rv-sulz.beispiel', rolle: 'admin' });

	const { spielplanErzeugen } = await import('./turnier');
	await spielplanErzeugen(r.id, db);
}
