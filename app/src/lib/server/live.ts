// Live-Kanal: verteilt Änderungen einer Runde an alle offenen Geräte (Gericht, Anzeigetafel, später Infoscreen/Fan-App).
// Ein Server-Prozess (eine Container-Instanz bzw. der Hallen-Laptop) – daher genügt ein Ereignis-Bus im Speicher.
import { EventEmitter } from 'node:events';
import { getDb, schema as t } from './db/index.ts';
import { gruppenTabelle, ladeRunde } from './turnier.ts';
import { ergebnisText } from '#lib/domain/ko.ts';
import { dauer } from '#lib/domain/zeitplan.ts';
import { prognose } from './ablauf.ts';
import { gesamtWertung } from './gesamt.ts';
import { istHalle, istOnline, jetzt } from './modus.ts';
import { asc, eq, inArray, ne, sql } from 'drizzle-orm';

export type LiveNachricht =
	| { typ: 'stand' }
	| { typ: 'signal'; feld: number; art: 'anpfiff' | 'halbzeit' | 'ende' | 'warnung' | 'hupe'; text: string };

const bus = new EventEmitter();
bus.setMaxListeners(500);

/** Hallen-Laptop: meldet, welche Runden gerade offen sind (dann hört der Laptop beim Server mit). */
let bedarf: (rundeId: number, an: boolean) => void = () => {};
export const setzeBedarfsMelder = (fn: typeof bedarf) => (bedarf = fn);

export function abonnieren(rundeId: number, fn: (n: LiveNachricht) => void) {
	const k = `runde:${rundeId}`;
	bus.on(k, fn);
	bedarf(rundeId, true);
	return () => {
		bus.off(k, fn);
		bedarf(rundeId, false);
	};
}
export function senden(rundeId: number, n: LiveNachricht) {
	bus.emit(`runde:${rundeId}`, n);
}

/** Alles, was Gericht und Anzeigetafel für eine Runde brauchen. */
export async function liveStand(rundeId: number) {
	const r = await ladeRunde(rundeId);
	if (!r) return null;
	const db = await getDb();
	const p = prognose(r);
	const alle = r.gruppen.flatMap((g) =>
		g.spiele.map((s) => ({
			id: s.id,
			nr: s.nr,
			/** „Spiel 3“ bzw. „Halbfinale 1“ */
			titel: s.titel,
			ko: s.ko,
			/** false: K.-o.-Spiel, bei dem die Mannschaften noch nicht feststehen */
			bereit: s.bereit,
			entscheidung: s.entscheidung,
			viererHeim: s.viererHeim,
			viererGast: s.viererGast,
			ergebnis: ergebnisText(s),
			gruppeId: g.id,
			gruppe: g.name,
			halbzeitMin: g.halbzeit,
			pauseMin: g.halbzeitpause,
			halbzeiten: g.halbzeiten,
			ggMin: g.goldenGoal,
			dauer: dauer(g),
			feld: s.feld,
			start: s.start,
			/** voraussichtlicher Beginn (Minuten), aus Anpfiff/Abpfiff und laufender Uhr */
			prognose: Math.round(p.get(s.id)?.start ?? s.start),
			prognoseEnde: Math.round(p.get(s.id)?.ende ?? s.start + dauer(g)),
			heimId: s.heimId,
			gastId: s.gastId,
			nichtAngetreten: s.nichtAngetreten,
			heim: s.heim.name,
			gast: s.gast.name,
			heimKurz: s.heim.kurz || s.heim.name,
			gastKurz: s.gast.kurz || s.gast.name,
			toreHeim: s.toreHeim,
			toreGast: s.toreGast,
			status: s.status,
			phase: s.phase,
			gelaufenMs: s.gelaufenMs,
			laeuftSeit: s.laeuftSeit,
			pauseSeit: s.pauseSeit,
			gestrichen: s.gestrichen
		}))
	);
	const offen = alle
		.filter((s) => s.status !== 'beendet' && !s.gestrichen)
		.sort((a, b) => Number(a.status === 'geplant') - Number(b.status === 'geplant') || a.prognose - b.prognose || a.start - b.start);
	const felder = Array.from({ length: Math.max(1, r.felder) }, (_, i) => i + 1).map((feld) => {
		const amFeld = offen.filter((s) => s.feld === feld);
		return { feld, spiel: amFeld[0] ?? null, naechste: amFeld.slice(1, 5) };
	});
	const aktuelleIds = felder.map((f) => f.spiel?.id).filter((x): x is number => !!x);
	const ereignisse = aktuelleIds.length
		? await db.select().from(t.spielereignis).where(inArray(t.spielereignis.spielId, aktuelleIds)).orderBy(asc(t.spielereignis.id))
		: [];
	const tabellen = Object.fromEntries(
		r.gruppen.map((g) => {
			const namen = new Map(g.mannschaften.map((m) => [m.mannschaftId, m.mannschaft.kurz || m.mannschaft.name]));
			const z = gruppenTabelle(g);
			return [
				g.id,
				z.map((x) => ({
					mannschaftId: x.mannschaft,
					name: namen.get(x.mannschaft) ?? '?',
					spiele: x.spiele,
					siege: x.siege,
					unentschieden: x.unentschieden,
					niederlagen: x.niederlagen,
					tore: x.tore,
					gegentore: x.gegentore,
					punkte: x.punkte,
					dq: !!x.disqualifiziert
				}))
			];
		})
	);
	// für Infoscreen und Fan-App: der ganze Tag, die Gruppen und die anderen Runden des Bewerbs
	const zaehlend = alle.filter((s) => !s.gestrichen && !s.nichtAngetreten);
	const runden = await db
		.select({ id: t.runde.id, nr: t.runde.nr, ort: t.runde.ort, datum: t.runde.datum })
		.from(t.runde)
		.where(eq(t.runde.bewerbId, r.bewerbId))
		.orderBy(asc(t.runde.nr));
	// Hallen-Laptop: arbeitet er gerade ohne Server, und wie viele Spiele warten aufs Übertragen?
	const halle = istHalle()
		? { online: istOnline(), offen: (await db.select({ n: sql<number>`count(*)::int` }).from(t.spiel).where(ne(t.spiel.rev, t.spiel.basisRev)))[0]?.n ?? 0 }
		: null;
	// Gesamtwertung über die Runden – nur für Gruppen, bei denen mehr als eine Runde zählt
	const gw = r.bewerb.art === 'gruempel' ? {} : await gesamtWertung(r.id, r);
	const kurz = new Map(r.gruppen.flatMap((g) => g.mannschaften.map((m) => [m.mannschaftId, m.mannschaft.kurz || m.mannschaft.name] as const)));
	const gesamt = Object.fromEntries(
		Object.values(gw)
			.filter((x) => x.anzahlRunden > 1)
			.map((x) => [
				x.gruppeId,
				{
					abRunde: x.abRunde,
					anzahl: x.anzahlRunden,
					zeilen: x.zeilen.map((z) => ({ mannschaftId: z.mannschaft, name: kurz.get(z.mannschaft) ?? z.name, spiele: z.spiele, tore: z.tore, gegentore: z.gegentore, punkte: z.punkte, dq: !!z.disqualifiziert }))
				}
			])
	);
	return {
		halle,
		gesamt,
		serverZeit: jetzt(), // am Laptop in Serverzeit, damit die Uhren gleich laufen
		runde: { id: r.id, art: r.bewerb.art, nr: r.nr, ort: r.ort, felder: r.felder, bewerb: r.bewerb.name, datum: r.datum, beginn: r.beginn },
		felder,
		spiele: alle,
		gruppen: r.gruppen.map((g) => ({
			id: g.id,
			name: g.name,
			halbzeit: g.halbzeit,
			halbzeiten: g.halbzeiten,
			ko: g.art === 'ko',
			mannschaften: g.mannschaften.map((m) => ({ id: m.mannschaftId, name: m.mannschaft.name, kurz: m.mannschaft.kurz || m.mannschaft.name }))
		})),
		pausen: r.pausen.map((x) => ({ beginn: x.beginn, dauer: x.dauer, name: x.bezeichnung })),
		ende: {
			plan: zaehlend.length ? Math.max(...zaehlend.map((s) => s.start + s.dauer)) : null,
			prognose: zaehlend.length ? Math.max(...zaehlend.map((s) => s.prognoseEnde)) : null
		},
		runden,
		ereignisse: ereignisse.map((e) => ({ id: e.id, spielId: e.spielId, art: e.art, seite: e.seite, detail: e.detail, halbzeit: e.halbzeit, spielzeitMs: e.spielzeitMs })),
		tabellen
	};
}
export type LiveStand = NonNullable<Awaited<ReturnType<typeof liveStand>>>;

export async function rundeVonSpiel(spielId: number): Promise<number | null> {
	const db = await getDb();
	const [z] = await db
		.select({ rundeId: t.gruppe.rundeId })
		.from(t.spiel)
		.innerJoin(t.gruppe, eq(t.gruppe.id, t.spiel.gruppeId))
		.where(eq(t.spiel.id, spielId));
	return z?.rundeId ?? null;
}
