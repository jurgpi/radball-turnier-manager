// Spieluhr auf dem Server: Aktionen des Wettkampfgerichts und automatische Übergänge.
// - Läuft die 1. Halbzeit ab, beginnt sofort die Halbzeitpause (ab dem genauen Ablaufzeitpunkt).
// - 30 s vor Pausenende kommt ein Hinweissignal; die 2. Halbzeit startet das Gericht von Hand (Schiedsrichter pfeift an).
// - Läuft die 2. Halbzeit ab, bleibt die Uhr bei 00:00 stehen; „Spiel beenden“ bestätigt das Gericht.
// - Grümpelturnier: eine Spielzeit ohne Pause. K.-o.-Spiele: bei Gleichstand Golden Goal, danach 4-Meter-Schießen.
// Zeitgeber werden nach einem Neustart des Servers aus der Datenbank wiederhergestellt.
import { akteur, UHR, type Akteur } from './akteur.ts';
import { istHalle, istOnline, jetzt as serverJetzt } from './modus.ts';
import { and, desc, eq, isNotNull, or } from 'drizzle-orm';
import { ablaufZeitpunkt, gelaufen, halbzeitMs, mmss, restzeit, type Phase, type UhrStand } from '#lib/domain/uhr.ts';
import { getDb, schema as t } from './db/index.ts';
import { ergebnisText, sieger } from '#lib/domain/ko.ts';
import { mitSeiten, protokoll } from './turnier.ts';
import { finalrundenFuellen } from './ko.ts';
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
	return mitSeiten(s);
}
type Spiel = Awaited<ReturnType<typeof ladeSpiel>>;

const stand = (s: Spiel): UhrStand => ({
	phase: s.phase as Phase,
	gelaufenMs: s.gelaufenMs,
	laeuftSeit: s.laeuftSeit,
	pauseSeit: s.pauseSeit,
	halbzeitMin: s.gruppe.halbzeit,
	pauseMin: s.gruppe.halbzeitpause,
	ggMin: s.gruppe.goldenGoal
});
/** letzter regulärer Abschnitt: 2. Halbzeit bzw. die einzige Spielzeit */
const letzterAbschnitt = (s: Spiel) => s.phase === 'h2' || (s.phase === 'h1' && s.gruppe.halbzeiten === 1);
/** K.-o.-Spiel ohne Sieger */
const unentschieden = (s: Spiel) => s.gruppe.art === 'ko' && !sieger(s);
const name = (s: Spiel) => `${s.gruppe.name} ${s.titel} ${s.heim.name} – ${s.gast.name}`;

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
	if (letzterAbschnitt(s) || u.phase === 'gg') {
		await speichern(spielId, { gelaufenMs: halbzeitMs(u), laeuftSeit: null });
		await protokoll('uhr.spielzeit', `${u.phase === 'gg' ? 'Golden Goal abgelaufen' : 'Spielzeit abgelaufen'}: ${name(s)}`, { spielId }, UHR);
		await signal(spielId, 'ende', !unentschieden(s) ? 'Spielende' : u.phase === 'gg' || !u.ggMin ? '4-Meter-Schießen' : 'Unentschieden – Golden Goal');
	} else if (u.phase === 'h1') {
		await speichern(spielId, { phase: 'hp', gelaufenMs: 0, laeuftSeit: null, pauseSeit: ablauf });
		await protokoll('uhr.halbzeit', `Halbzeit: ${name(s)}`, { spielId }, UHR);
		await signal(spielId, 'halbzeit', 'Halbzeit');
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
	const halbzeit = { h2: 2, gg: 3, '4m': 4 }[u.phase as string] ?? 1;
	let text = '';

	switch (a.art) {
		case 'start': {
			if (u.phase === 'geplant') {
				if (!s.bereit) throw new UhrFehler('Die Mannschaften für dieses Spiel stehen noch nicht fest. Im Spielplan lassen sie sich von Hand festlegen.');
				await speichern(s.id, { phase: 'h1', status: 'laeuft', gelaufenMs: 0, laeuftSeit: jetzt, anpfiff: jetzt });
				await signal(s.id, 'anpfiff', 'Anpfiff');
				text = `Anpfiff: ${name(s)}`;
			} else if (u.phase === 'hp') {
				await speichern(s.id, { phase: 'h2', gelaufenMs: 0, laeuftSeit: jetzt, pauseSeit: null });
				await signal(s.id, 'anpfiff', 'Anpfiff 2. Halbzeit');
				text = `Anpfiff 2. Halbzeit: ${name(s)}`;
			} else if (u.phase === '4m') {
				return;
			} else if (u.laeuftSeit === null) {
				if (u.phase === 'gg' && !unentschieden(s)) throw new UhrFehler('Das Golden Goal ist gefallen. Bitte „Spiel beenden“ drücken.');
				if (restzeit(u, jetzt) <= 0) {
					if (unentschieden(s) && letzterAbschnitt(s) && s.gruppe.goldenGoal > 0) {
						await speichern(s.id, { phase: 'gg', gelaufenMs: 0, laeuftSeit: jetzt });
						await signal(s.id, 'anpfiff', 'Golden Goal');
						text = `Golden Goal: ${name(s)}`;
						break;
					}
					if (unentschieden(s) && (letzterAbschnitt(s) || u.phase === 'gg')) {
						await speichern(s.id, { phase: '4m', gelaufenMs: 0, viererHeim: 0, viererGast: 0 });
						text = `4-Meter-Schießen: ${name(s)}`;
						break;
					}
					if (u.phase === 'h1' && s.gruppe.halbzeiten !== 1) {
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
			if (u.phase !== 'h1' && u.phase !== 'h2' && u.phase !== 'gg') throw new UhrFehler('Korrektur nur während der Spielzeit.');
			const neu = Math.min(halbzeitMs(u), Math.max(0, zeit - a.ms));
			await speichern(s.id, { gelaufenMs: neu, laeuftSeit: u.laeuftSeit === null ? null : jetzt });
			text = `Uhr korrigiert (${a.ms > 0 ? '+' : '−'}${Math.abs(a.ms / 1000)} s): ${name(s)}`;
			break;
		}
		case 'halbzeit':
			if (u.phase !== 'h1' || s.gruppe.halbzeiten === 1) throw new UhrFehler('Halbzeit ist nur in der 1. Halbzeit möglich.');
			await speichern(s.id, { phase: 'hp', gelaufenMs: 0, laeuftSeit: null, pauseSeit: jetzt });
			await signal(s.id, 'halbzeit', 'Halbzeit');
			text = `Halbzeit (von Hand): ${name(s)}`;
			break;
		case 'tor': {
			if (u.phase === 'geplant') throw new UhrFehler('Erst anpfeifen.');
			if (u.phase === '4m') {
				await speichern(s.id, a.seite === 'heim' ? { viererHeim: (s.viererHeim ?? 0) + 1 } : { viererGast: (s.viererGast ?? 0) + 1 });
				await db.insert(t.spielereignis).values({ spielId: s.id, art: 'vierer', seite: a.seite, detail: '4-m-Treffer', halbzeit, spielzeitMs: 0 });
				text = `4-m-Treffer für ${a.seite === 'heim' ? s.heim.name : s.gast.name}: ${name(s)}`;
				break;
			}
			if (u.phase === 'gg' && !unentschieden(s)) throw new UhrFehler('Das Golden Goal ist schon gefallen. Bitte „Spiel beenden“ drücken.');
			if (u.phase === 'gg') {
				// Golden Goal: Uhr anhalten; das Gericht bestätigt mit „Spiel beenden“ (oder nimmt das Tor zurück)
				await speichern(s.id, { gelaufenMs: Math.min(zeit, halbzeitMs(u)), laeuftSeit: null });
				await signal(s.id, 'ende', 'Golden Goal!');
			}
			await speichern(s.id, a.seite === 'heim' ? { toreHeim: s.toreHeim + 1 } : { toreGast: s.toreGast + 1 });
			await db.insert(t.spielereignis).values({ spielId: s.id, art: 'tor', seite: a.seite, halbzeit, spielzeitMs: zeit });
			text = `Tor für ${a.seite === 'heim' ? s.heim.name : s.gast.name}: ${name(s)}`;
			break;
		}
		case 'torMinus': {
			const vierer = u.phase === '4m';
			const tore = vierer ? ((a.seite === 'heim' ? s.viererHeim : s.viererGast) ?? 0) : a.seite === 'heim' ? s.toreHeim : s.toreGast;
			if (tore <= 0) return;
			if (vierer) await speichern(s.id, a.seite === 'heim' ? { viererHeim: tore - 1 } : { viererGast: tore - 1 });
			else await speichern(s.id, a.seite === 'heim' ? { toreHeim: tore - 1 } : { toreGast: tore - 1 });
			const [letztes] = await db
				.select()
				.from(t.spielereignis)
				.where(and(eq(t.spielereignis.spielId, s.id), eq(t.spielereignis.art, vierer ? 'vierer' : 'tor'), eq(t.spielereignis.seite, a.seite)))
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
			if (letztes.art === 'tor' && u.phase === '4m') throw new UhrFehler('Im 4-Meter-Schießen lassen sich nur noch dessen Treffer zurücknehmen.');
			if (letztes.art === 'vierer') await speichern(s.id, letztes.seite === 'heim' ? { viererHeim: Math.max(0, (s.viererHeim ?? 0) - 1) } : { viererGast: Math.max(0, (s.viererGast ?? 0) - 1) });
			if (letztes.art === 'tor') await speichern(s.id, letztes.seite === 'heim' ? { toreHeim: Math.max(0, s.toreHeim - 1) } : { toreGast: Math.max(0, s.toreGast - 1) });
			await db.delete(t.spielereignis).where(eq(t.spielereignis.id, letztes.id));
			text = `Rückgängig (${letztes.art === 'tor' ? 'Tor' : letztes.detail}): ${name(s)}`;
			break;
		}
		case 'ende':
			if (!letzterAbschnitt(s) && u.phase !== 'gg' && u.phase !== '4m') throw new UhrFehler('Beenden ist erst in der 2. Halbzeit möglich.');
			if (unentschieden(s)) throw new UhrFehler('Das Spiel braucht einen Sieger: bei Gleichstand Golden Goal, danach 4-Meter-Schießen.');
			await speichern(s.id, { entscheidung: u.phase === 'gg' ? 'gg' : u.phase === '4m' ? '4m' : null, phase: 'ende', status: 'beendet', gelaufenMs: Math.min(zeit, halbzeitMs(u)), laeuftSeit: null, abpfiff: jetzt });
			text = `Spiel beendet ${ergebnisText({ ...s, entscheidung: u.phase === 'gg' ? 'gg' : u.phase === '4m' ? '4m' : null })}: ${name(s)}`;
			break;
		case 'hupe':
			await signal(s.id, 'hupe', 'Hupe');
			return;
	}
	await protokoll(`uhr.${a.art}`, text, { spielId: s.id }, wer);
	await zeitgeberPlanen(s.id);
	if (a.art === 'ende') await finalrundenFuellen(s.gruppe.rundeId); // Grümpelturnier: nächste K.-o.-Spiele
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
