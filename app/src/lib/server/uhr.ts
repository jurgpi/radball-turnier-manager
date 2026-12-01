// Spieluhr auf dem Server: Aktionen des Wettkampfgerichts und automatische Übergänge.
// - Läuft die 1. Halbzeit ab, beginnt sofort die Halbzeitpause (ab dem genauen Ablaufzeitpunkt).
// - 30 s vor Pausenende kommt ein Hinweissignal; die 2. Halbzeit startet das Gericht von Hand (Schiedsrichter pfeift an).
// - Läuft die 2. Halbzeit ab, bleibt die Uhr bei 00:00 stehen; „Spiel beenden“ bestätigt das Gericht.
// Zeitgeber werden nach einem Neustart des Servers aus der Datenbank wiederhergestellt.
import { akteur, UHR, type Akteur } from './akteur.ts';
import { istHalle, istOnline, jetzt as serverJetzt } from './modus.ts';
import { and, desc, eq, isNotNull, or } from 'drizzle-orm';
import { ablaufZeitpunkt, gelaufen, halbzeitMs, mmss, restzeit, type Phase, type UhrStand } from '#lib/domain/uhr.ts';
import { getDb, schema as t } from './db/index.ts';
import { protokoll } from './turnier.ts';
import { rundeVonSpiel, senden } from './live.ts';

export type Aktion =
	| { art: 'start' }
	| { art: 'stopp' }
	| { art: 'korrektur'; ms: number }
	| { art: 'halbzeit' }
	| { art: 'tor'; seite: 'heim' | 'gast' }
	| { art: 'torMinus'; seite: 'heim' | 'gast' }
	| { art: 'strafe'; seite: 'heim' | 'gast'; detail: 'Verwarnung' | '4-m-Strafstoß' | 'Ausschluss' }
	| { art: 'rueckgaengig' }
	| { art: 'ende' }
	| { art: 'hupe' };

export class UhrFehler extends Error {}

const zeitgeber = new Map<number, ReturnType<typeof setTimeout>[]>();

async function ladeSpiel(spielId: number) {
	const db = await getDb();
	const s = await db.query.spiel.findFirst({ where: eq(t.spiel.id, spielId), with: { gruppe: true, heim: true, gast: true } });
	if (!s) throw new UhrFehler('Spiel nicht gefunden.');
	return s;
}
type Spiel = Awaited<ReturnType<typeof ladeSpiel>>;

const stand = (s: Spiel): UhrStand => ({
	phase: s.phase as Phase,
	gelaufenMs: s.gelaufenMs,
	laeuftSeit: s.laeuftSeit,
	pauseSeit: s.pauseSeit,
	halbzeitMin: s.gruppe.halbzeit,
	pauseMin: s.gruppe.halbzeitpause
});
const name = (s: Spiel) => `${s.gruppe.name} Spiel ${s.nr} ${s.heim.name} – ${s.gast.name}`;

async function speichern(id: number, werte: Partial<typeof t.spiel.$inferInsert>) {
	const db = await getDb();
	await db.update(t.spiel).set(werte).where(eq(t.spiel.id, id));
}

function zeitgeberLoeschen(id: number) {
	for (const z of zeitgeber.get(id) ?? []) clearTimeout(z);
	zeitgeber.delete(id);
}

/** Hallen-Laptop: wieder online – ab jetzt führt der Server die Uhren. */
export function alleZeitgeberStoppen() {
	for (const id of [...zeitgeber.keys()]) zeitgeberLoeschen(id);
}

/** Plant Halbzeit-Ende bzw. Pausen-Hinweis neu. */
export async function zeitgeberPlanen(spielId: number) {
	zeitgeberLoeschen(spielId);
	if (istHalle() && istOnline()) return; // Laptop mit Internet: der Server führt die Uhr (Halbzeit, Spielende, Signale)
	const s = await ladeSpiel(spielId);
	const u = stand(s);
	const jetzt = serverJetzt();
	const liste: ReturnType<typeof setTimeout>[] = [];
	const ablauf = ablaufZeitpunkt(u);
	if (ablauf !== null) liste.push(setTimeout(() => void halbzeitAbgelaufen(spielId).catch(console.error), Math.max(0, ablauf - jetzt)));
	if (u.phase === 'hp' && u.pauseSeit !== null) {
		const warn = u.pauseSeit + u.pauseMin * 60_000 - 30_000;
		if (warn > jetzt) liste.push(setTimeout(() => void signal(spielId, 'warnung', 'Noch 30 Sekunden Pause').catch(console.error), warn - jetzt));
	}
	if (liste.length) zeitgeber.set(spielId, liste);
}

async function signal(spielId: number, art: 'anpfiff' | 'halbzeit' | 'ende' | 'warnung' | 'hupe', text: string) {
	const s = await ladeSpiel(spielId);
	const rundeId = await rundeVonSpiel(spielId);
	if (rundeId) senden(rundeId, { typ: 'signal', feld: s.feld, art, text });
}

async function aktualisieren(spielId: number) {
	const rundeId = await rundeVonSpiel(spielId);
	if (rundeId) senden(rundeId, { typ: 'stand' });
}

/** Vom Zeitgeber aufgerufen, wenn eine Halbzeit abgelaufen ist. */
async function halbzeitAbgelaufen(spielId: number) {
	const s = await ladeSpiel(spielId);
	const u = stand(s);
	const ablauf = ablaufZeitpunkt(u);
	if (ablauf === null || ablauf > serverJetzt() + 50) return; // inzwischen gestoppt oder korrigiert
	if (u.phase === 'h1') {
		await speichern(spielId, { phase: 'hp', gelaufenMs: 0, laeuftSeit: null, pauseSeit: ablauf });
		await protokoll('uhr.halbzeit', `Halbzeit: ${name(s)}`, { spielId }, UHR);
		await signal(spielId, 'halbzeit', 'Halbzeit');
	} else if (u.phase === 'h2') {
		await speichern(spielId, { gelaufenMs: halbzeitMs(u), laeuftSeit: null });
		await protokoll('uhr.spielzeit', `Spielzeit abgelaufen: ${name(s)}`, { spielId }, UHR);
		await signal(spielId, 'ende', 'Spielende');
	}
	await zeitgeberPlanen(spielId);
	await aktualisieren(spielId);
}

export async function aktion(spielId: number, a: Aktion, wer: Akteur = akteur()) {
	const db = await getDb();
	const s = await ladeSpiel(spielId);
	if (s.status === 'beendet' && a.art !== 'hupe') throw new UhrFehler('Das Spiel ist bereits beendet.');
	const u = stand(s);
	const jetzt = serverJetzt();
	const zeit = gelaufen(u, jetzt);
	const halbzeit = u.phase === 'h2' ? 2 : 1;
	let text = '';

	switch (a.art) {
		case 'start': {
			if (u.phase === 'geplant') {
				await speichern(s.id, { phase: 'h1', status: 'laeuft', gelaufenMs: 0, laeuftSeit: jetzt, anpfiff: jetzt });
				await signal(s.id, 'anpfiff', 'Anpfiff');
				text = `Anpfiff: ${name(s)}`;
			} else if (u.phase === 'hp') {
				await speichern(s.id, { phase: 'h2', gelaufenMs: 0, laeuftSeit: jetzt, pauseSeit: null });
				await signal(s.id, 'anpfiff', 'Anpfiff 2. Halbzeit');
				text = `Anpfiff 2. Halbzeit: ${name(s)}`;
			} else if (u.laeuftSeit === null) {
				if (restzeit(u, jetzt) <= 0) {
					if (u.phase === 'h1') {
						await speichern(s.id, { phase: 'hp', gelaufenMs: 0, pauseSeit: jetzt });
						text = `Halbzeit: ${name(s)}`;
						break;
					}
					throw new UhrFehler('Die Spielzeit ist abgelaufen. Bitte „Spiel beenden“ drücken.');
				}
				await speichern(s.id, { laeuftSeit: jetzt });
				text = `Uhr weiter bei ${mmss(restzeit(u, jetzt))}: ${name(s)}`;
			} else return;
			break;
		}
		case 'stopp':
			if (u.laeuftSeit === null) return;
			await speichern(s.id, { gelaufenMs: Math.min(zeit, halbzeitMs(u)), laeuftSeit: null });
			text = `Uhr gestoppt bei ${mmss(restzeit(u, jetzt))}: ${name(s)}`;
			break;
		case 'korrektur': {
			if (u.phase !== 'h1' && u.phase !== 'h2') throw new UhrFehler('Korrektur nur während einer Halbzeit.');
			const neu = Math.min(halbzeitMs(u), Math.max(0, zeit - a.ms));
			await speichern(s.id, { gelaufenMs: neu, laeuftSeit: u.laeuftSeit === null ? null : jetzt });
			text = `Uhr korrigiert (${a.ms > 0 ? '+' : '−'}${Math.abs(a.ms / 1000)} s): ${name(s)}`;
			break;
		}
		case 'halbzeit':
			if (u.phase !== 'h1') throw new UhrFehler('Halbzeit ist nur in der 1. Halbzeit möglich.');
			await speichern(s.id, { phase: 'hp', gelaufenMs: 0, laeuftSeit: null, pauseSeit: jetzt });
			await signal(s.id, 'halbzeit', 'Halbzeit');
			text = `Halbzeit (von Hand): ${name(s)}`;
			break;
		case 'tor': {
			if (u.phase === 'geplant') throw new UhrFehler('Erst anpfeifen.');
			await speichern(s.id, a.seite === 'heim' ? { toreHeim: s.toreHeim + 1 } : { toreGast: s.toreGast + 1 });
			await db.insert(t.spielereignis).values({ spielId: s.id, art: 'tor', seite: a.seite, halbzeit, spielzeitMs: zeit });
			text = `Tor für ${a.seite === 'heim' ? s.heim.name : s.gast.name}: ${name(s)}`;
			break;
		}
		case 'torMinus': {
			const tore = a.seite === 'heim' ? s.toreHeim : s.toreGast;
			if (tore <= 0) return;
			await speichern(s.id, a.seite === 'heim' ? { toreHeim: tore - 1 } : { toreGast: tore - 1 });
			const [letztes] = await db
				.select()
				.from(t.spielereignis)
				.where(and(eq(t.spielereignis.spielId, s.id), eq(t.spielereignis.art, 'tor'), eq(t.spielereignis.seite, a.seite)))
				.orderBy(desc(t.spielereignis.id))
				.limit(1);
			if (letztes) await db.delete(t.spielereignis).where(eq(t.spielereignis.id, letztes.id));
			text = `Tor abgezogen bei ${a.seite === 'heim' ? s.heim.name : s.gast.name}: ${name(s)}`;
			break;
		}
		case 'strafe':
			if (u.phase === 'geplant') throw new UhrFehler('Erst anpfeifen.');
			await db.insert(t.spielereignis).values({ spielId: s.id, art: 'strafe', seite: a.seite, detail: a.detail, halbzeit, spielzeitMs: zeit });
			text = `${a.detail} für ${a.seite === 'heim' ? s.heim.name : s.gast.name}: ${name(s)}`;
			break;
		case 'rueckgaengig': {
			const [letztes] = await db.select().from(t.spielereignis).where(eq(t.spielereignis.spielId, s.id)).orderBy(desc(t.spielereignis.id)).limit(1);
			if (!letztes) return;
			if (letztes.art === 'tor') await speichern(s.id, letztes.seite === 'heim' ? { toreHeim: Math.max(0, s.toreHeim - 1) } : { toreGast: Math.max(0, s.toreGast - 1) });
			await db.delete(t.spielereignis).where(eq(t.spielereignis.id, letztes.id));
			text = `Rückgängig (${letztes.art === 'tor' ? 'Tor' : letztes.detail}): ${name(s)}`;
			break;
		}
		case 'ende':
			if (u.phase !== 'h2') throw new UhrFehler('Beenden ist in der 2. Halbzeit möglich.');
			await speichern(s.id, { phase: 'ende', status: 'beendet', gelaufenMs: Math.min(zeit, halbzeitMs(u)), laeuftSeit: null, abpfiff: jetzt });
			text = `Spiel beendet ${s.toreHeim} : ${s.toreGast}: ${name(s)}`;
			break;
		case 'hupe':
			await signal(s.id, 'hupe', 'Hupe');
			return;
	}
	await protokoll(`uhr.${a.art}`, text, { spielId: s.id }, wer);
	await zeitgeberPlanen(s.id);
	await aktualisieren(s.id);
}

/** Nach einem Serverstart: laufende Uhren und Pausen wieder überwachen. */
export async function uhrenWiederaufnehmen() {
	if (istHalle() && istOnline()) return; // ohne Internet übernimmt der Laptop die Uhr
	const db = await getDb();
	const laufend = await db
		.select({ id: t.spiel.id })
		.from(t.spiel)
		.where(or(isNotNull(t.spiel.laeuftSeit), eq(t.spiel.phase, 'hp')));
	for (const s of laufend) {
		await zeitgeberPlanen(s.id);
		const u = stand(await ladeSpiel(s.id));
		const ablauf = ablaufZeitpunkt(u);
		if (ablauf !== null && ablauf <= serverJetzt()) await halbzeitAbgelaufen(s.id);
	}
}
