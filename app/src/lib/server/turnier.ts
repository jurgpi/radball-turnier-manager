// Datenbank-Funktionen rund um einen Turniertag: laden, Spielplan erzeugen, Zeitplan berechnen, protokollieren.
import { akteur, type Akteur } from './akteur.ts';
import { istHalle } from './modus.ts';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { getDb, schema as t } from './db';

type Db = Awaited<ReturnType<typeof getDb>>;
const D = async (db?: Db) => db ?? (await getDb());
import { jederGegenJeden } from '#lib/domain/spielplan.ts';
import { dauer, hhmm, planeZeitplan, type ZGruppe, type ZSpiel } from '#lib/domain/zeitplan.ts';

export async function protokoll(typ: string, text: string, daten?: unknown, wer: Akteur = akteur()) {
	const db = await getDb();
	// am Hallen-Laptop: Eintrag für den Server vormerken (wird beim nächsten Abgleich übertragen)
	await db.insert(t.ereignis).values({ uid: crypto.randomUUID(), typ, text, daten: daten ?? null, benutzer: wer.name, rolle: wer.rolle, offen: istHalle() });
}

export async function ladeRunde(rundeId: number, dbIn?: Db) {
	const db = await D(dbIn);
	const runde = await db.query.runde.findFirst({
		where: eq(t.runde.id, rundeId),
		with: {
			bewerb: true,
			pausen: { orderBy: asc(t.pausenblock.beginn) },
			gruppen: {
				orderBy: asc(t.gruppe.reihenfolge),
				with: {
					mannschaften: { with: { mannschaft: true } },
					spiele: { orderBy: asc(t.spiel.nr), with: { heim: true, gast: true } }
				}
			}
		}
	});
	return runde ?? null;
}
export type RundeDetail = NonNullable<Awaited<ReturnType<typeof ladeRunde>>>;

/** Erzeugt für alle Gruppen ohne beendete Spiele den Spielplan neu und berechnet danach den Zeitplan. */
export async function spielplanErzeugen(rundeId: number, dbIn?: Db): Promise<boolean> {
	const db = await D(dbIn);
	const r = await ladeRunde(rundeId, db);
	if (!r) return false;
	for (const g of r.gruppen) {
		if (g.spiele.some((s) => s.status !== 'geplant')) continue;
		await db.delete(t.spiel).where(eq(t.spiel.gruppeId, g.id));
		const teams = g.mannschaften.map((m) => m.mannschaftId).sort((a, b) => a - b);
		const paare = jederGegenJeden(teams);
		if (paare.length)
			await db.insert(t.spiel).values(paare.map((p, i) => ({ gruppeId: g.id, nr: i + 1, heimId: p.heim, gastId: p.gast })));
	}
	return zeitplanBerechnen(rundeId, db, 'neu');
}

/**
 * Berechnet Feld und Anfangszeit aller offenen Spiele; beendete und laufende Spiele bleiben fix.
 * art „zeiten“: Ist die Reihenfolge von Hand angepasst, bleibt sie – nur die Zeiten werden neu gerechnet
 *               (für Änderungen an Beginn, Pausen, Spielzeiten, gelöschten Gruppen).
 * art „neu“:    Automatisch neu planen (neue Spiele, Feldanzahl, Feld einer Gruppe, Wechsel, Gruppenreihenfolge).
 * Rückgabe: true, wenn dabei eine von Hand angepasste Reihenfolge ersetzt wurde.
 */
export async function zeitplanBerechnen(rundeId: number, dbIn?: Db, art: 'neu' | 'zeiten' = 'neu'): Promise<boolean> {
	const db = await D(dbIn);
	const r = await ladeRunde(rundeId, db);
	if (!r) return false;
	if (r.manuellSortiert && art === 'zeiten') {
		const { zeitenBehalten } = await import('./ablauf.ts');
		await zeitenBehalten(r);
		return false;
	}
	if (r.manuellSortiert) await db.update(t.runde).set({ manuellSortiert: false }).where(eq(t.runde.id, rundeId));
	const gruppen: ZGruppe[] = r.gruppen.map((g) => ({
		id: g.id,
		reihenfolge: g.reihenfolge,
		halbzeit: g.halbzeit,
		halbzeitpause: g.halbzeitpause,
		pauseNachSpiel: g.pauseNachSpiel,
		feld: g.feld === 'auto' ? 'auto' : Number(g.feld),
		zyklus: g.zyklus
	}));
	const spiele: ZSpiel[] = r.gruppen.flatMap((g) =>
		g.spiele
			.filter((s) => !s.gestrichen && !s.nichtAngetreten)
			.map((s) => ({
				id: s.id,
				gruppeId: g.id,
				nr: s.nr,
				heim: s.heimId,
				gast: s.gastId,
				fix: s.status !== 'geplant' ? { feld: s.feld, start: s.start, ende: s.start + dauer(g) } : undefined
			}))
	);
	const plan = planeZeitplan({
		beginn: hhmm(r.beginn),
		felder: r.felder,
		pauseGruppenwechsel: r.pauseGruppenwechsel,
		pausen: r.pausen.map((p) => ({ beginn: hhmm(p.beginn), dauer: p.dauer })),
		gruppen,
		spiele
	});
	for (const [id, p] of plan.spiele) {
		const s = spiele.find((x) => x.id === id);
		if (s?.fix) continue;
		await db.update(t.spiel).set({ feld: p.feld, start: p.start }).where(eq(t.spiel.id, id));
	}
	return r.manuellSortiert;
}

/** Zusatz für Rückmeldungen, wenn eine von Hand angepasste Reihenfolge neu geplant wurde. */
export const hinweisNeuGeplant = (ersetzt: boolean) => (ersetzt ? ' Die von Hand angepasste Reihenfolge im Zeitplan wurde dabei neu geplant.' : '');

/** Gruppen einer Runde neu durchnummerieren (0, 1, 2 …). */
export async function reihenfolgeNormalisieren(rundeId: number) {
	const db = await getDb();
	const gs = await db.select().from(t.gruppe).where(eq(t.gruppe.rundeId, rundeId)).orderBy(asc(t.gruppe.reihenfolge), asc(t.gruppe.id));
	for (let i = 0; i < gs.length; i++) if (gs[i].reihenfolge !== i) await db.update(t.gruppe).set({ reihenfolge: i }).where(eq(t.gruppe.id, gs[i].id));
}

export async function gruppenDerRunde(rundeId: number) {
	const db = await getDb();
	return db.select().from(t.gruppe).where(eq(t.gruppe.rundeId, rundeId)).orderBy(asc(t.gruppe.reihenfolge));
}

export { and, eq, inArray };
