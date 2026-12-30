// Hallen-Laptop: Der Server bleibt die Zentrale, der Laptop hält die Geräte im Hallen-WLAN am Laufen.
// Mit Internet (Stufe 1):
// - Abgleich: alle paar Sekunden und sofort nach jeder Eingabe die Turnierdaten vom Server holen und lokal speichern.
// - Live: für jede Runde, die im Hallen-WLAN offen ist, den Live-Strom des Servers mithören (Stand + Signale wie Halbzeit).
// - Eingaben: Schreibzugriffe gehen im Namen der angemeldeten Person an den Server; danach sofort abgleichen.
// Ohne Internet (Stufe 2):
// - Spielbetrieb (Uhr, Tore, Strafen, Ergebnisse, Streichen, Nichtantreten) läuft lokal weiter, der Laptop führt die Uhr.
// - In der Halle geänderte Spiele erkennt der Laptop am Änderungszähler (rev ≠ basisRev).
// - Sobald der Server erreichbar ist: zuerst diese Spiele und die Protokolleinträge senden, dann wieder spiegeln.
import { eq, getTableColumns, inArray, ne, notInArray, sql, type Column } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { getDb, schema as t } from './db/index.ts';
import { senden, setzeBedarfsMelder, type LiveNachricht } from './live.ts';
import { istHalle, istOnline, serverUrl, setzeOnline, setzeZeitVersatz, syncToken } from './modus.ts';
import { SYNC_TABELLEN, type HochDaten, type SyncDaten } from './sync.ts';
import type { Angemeldet } from './auth.ts';

const TAKT_MS = 5000;

export const verbindung = { letzterAbgleich: 0, fehler: '' };

const auth = () => ({ authorization: `Bearer ${syncToken()}` });

// ---------- Wechsel online ⇄ offline ----------

async function offlineGehen(grund: string) {
	verbindung.fehler = grund;
	if (!istOnline()) return;
	setzeOnline(false);
	console.warn(`[Halle] Server nicht erreichbar (${grund}) – Laptop arbeitet selbstständig weiter.`);
	// laufende Uhren übernimmt jetzt der Laptop (Halbzeit, Spielende, Signale)
	const { uhrenWiederaufnehmen } = await import('./uhr.ts');
	await uhrenWiederaufnehmen();
	await standMelden();
}

async function onlineGehen() {
	if (istOnline()) return;
	setzeOnline(true);
	const { alleZeitgeberStoppen } = await import('./uhr.ts');
	alleZeitgeberStoppen(); // ab jetzt wieder der Server
	console.log('[Halle] Server wieder erreichbar – Abgleich läuft wieder.');
}

async function standMelden() {
	const db = await getDb();
	for (const r of await db.select({ id: t.runde.id }).from(t.runde)) senden(r.id, { typ: 'stand' });
}

/** Für die Anzeige am Wettkampfgericht: wie viele Spiele sind in der Halle geändert und noch nicht beim Server? */
export async function offeneAenderungen() {
	const db = await getDb();
	const [z] = await db.select({ n: sql<number>`count(*)::int` }).from(t.spiel).where(ne(t.spiel.rev, t.spiel.basisRev));
	return z?.n ?? 0;
}

// ---------- Abgleich ----------

let letzterInhalt = '';
let laeuft: Promise<boolean> | null = null;

/** Sendet offene Hallen-Änderungen, holt dann die Daten vom Server und übernimmt sie. true = erfolgreich. */
export function abgleichen(): Promise<boolean> {
	laeuft ??= abrufen().finally(() => (laeuft = null));
	return laeuft;
}

async function abrufen(): Promise<boolean> {
	try {
		await hochladen();
		const t0 = Date.now();
		const r = await fetch(`${serverUrl()}/api/sync/daten`, { headers: auth(), signal: AbortSignal.timeout(8000) });
		if (!r.ok) throw new Error(`Server antwortet ${r.status}`);
		const text = await r.text();
		const t1 = Date.now();
		const daten = JSON.parse(text) as SyncDaten;
		setzeZeitVersatz(daten.serverZeit - Math.round((t0 + t1) / 2));
		// erst wieder „online“, dann übernehmen – so laufen keine lokalen Uhren mehr, wenn der Server-Stand kommt
		const warOffline = !istOnline();
		await onlineGehen();
		const inhalt = JSON.stringify(daten.tabellen);
		if (inhalt !== letzterInhalt || warOffline) {
			await uebernehmen(daten);
			letzterInhalt = inhalt;
			await standMelden();
		}
		verbindung.fehler = '';
		verbindung.letzterAbgleich = Date.now();
		return true;
	} catch (e) {
		await offlineGehen((e as Error).message);
		return false;
	}
}

/** In der Halle geänderte Spiele und vorgemerkte Protokolleinträge an den Server senden. */
async function hochladen() {
	const db = await getDb();
	const spiele = await db.select().from(t.spiel).where(ne(t.spiel.rev, t.spiel.basisRev));
	const protokoll = await db.select().from(t.ereignis).where(eq(t.ereignis.offen, true));
	if (!spiele.length && !protokoll.length) return;
	const ids = spiele.map((s) => s.id);
	const ereignisse = ids.length ? await db.select().from(t.spielereignis).where(inArray(t.spielereignis.spielId, ids)) : [];
	const daten: HochDaten = {
		spiele: spiele.map((s) => ({
			id: s.id,
			basisRev: s.basisRev,
			werte: {
				status: s.status, phase: s.phase, toreHeim: s.toreHeim, toreGast: s.toreGast, gelaufenMs: s.gelaufenMs, laeuftSeit: s.laeuftSeit,
				pauseSeit: s.pauseSeit, anpfiff: s.anpfiff, abpfiff: s.abpfiff, gestrichen: s.gestrichen, nichtAngetreten: s.nichtAngetreten, wertung: s.wertung,
				ko: { heimId: s.heimId, gastId: s.gastId, heimFest: s.heimFest, gastFest: s.gastFest, entscheidung: s.entscheidung, viererHeim: s.viererHeim, viererGast: s.viererGast }
			},
			ereignisse: ereignisse
				.filter((e) => e.spielId === s.id)
				.sort((a, b) => a.id - b.id)
				.map((e) => ({ art: e.art, seite: e.seite, detail: e.detail, halbzeit: e.halbzeit, spielzeitMs: e.spielzeitMs, zeit: e.zeit.toISOString() }))
		})),
		protokoll: protokoll.map((p) => ({ uid: p.uid, zeit: p.zeit.toISOString(), benutzer: p.benutzer, rolle: p.rolle, typ: p.typ, text: p.text, daten: p.daten }))
	};
	const r = await fetch(`${serverUrl()}/api/sync/hoch`, {
		method: 'POST',
		headers: { ...auth(), 'content-type': 'application/json' },
		body: JSON.stringify(daten),
		signal: AbortSignal.timeout(15_000)
	});
	if (!r.ok) throw new Error(`Übertragen fehlgeschlagen (${r.status})`);
	if (protokoll.length) await db.update(t.ereignis).set({ offen: false }).where(inArray(t.ereignis.id, protokoll.map((p) => p.id)));
	console.log(`[Halle] ${spiele.length} Spiele und ${protokoll.length} Protokolleinträge an den Server übertragen.`);
}

/** Zeilen einer Tabelle in die passenden Typen zurückwandeln (Zeitstempel kommen als Text). */
function wandeln(tabelle: PgTable, zeilen: Record<string, unknown>[]) {
	const spalten = Object.entries(getTableColumns(tabelle)) as [string, Column][];
	const zeit = spalten.filter(([, c]) => c.columnType === 'PgTimestamp').map(([k]) => k);
	return zeilen.map((z) => {
		const n = { ...z };
		for (const k of zeit) if (typeof n[k] === 'string') n[k] = new Date(n[k] as string);
		return n;
	});
}

async function uebernehmen(daten: SyncDaten) {
	const db = await getDb();
	await db.transaction(async (tx) => {
		// Übernahme vom Server ist keine Änderung in der Halle: Änderungszähler bleiben, wie sie vom Server kommen
		await tx.execute(sql`SELECT set_config('radball.abgleich', 'ja', true)`);
		// erst Kinder entfernen, die es am Server nicht mehr gibt …
		for (const name of [...SYNC_TABELLEN].reverse()) {
			const tab = t[name] as PgTable;
			const zeilen = daten.tabellen[name] ?? [];
			if (name === 'gruppeMannschaft' || name === 'rollenPin') await tx.delete(tab); // Tabellen ohne id: neu befüllen
			else {
				const ids = zeilen.map((z) => z.id as number);
				const idSpalte = (t[name] as unknown as { id: Column }).id;
				if (ids.length) await tx.delete(tab).where(notInArray(idSpalte, ids));
				else await tx.delete(tab);
			}
		}
		// … dann Eltern vor Kindern einfügen bzw. aktualisieren
		for (const name of SYNC_TABELLEN) {
			const tab = t[name] as PgTable;
			let zeilen = wandeln(tab, daten.tabellen[name] ?? []);
			if (!zeilen.length) continue;
			// Spiele: Stand beim Abgleich merken (rev = basisRev → „nicht in der Halle geändert“)
			if (name === 'spiel') zeilen = zeilen.map((z) => ({ ...z, basisRev: z.rev }));
			const spalten = Object.entries(getTableColumns(tab)) as [string, Column][];
			const vorhanden = new Set(Object.keys(zeilen[0]));
			const set = Object.fromEntries(spalten.filter(([k]) => vorhanden.has(k) && k !== 'id').map(([k, c]) => [k, sql.raw(`excluded."${c.name}"`)]));
			for (let i = 0; i < zeilen.length; i += 200) {
				const stueck = zeilen.slice(i, i + 200);
				if (name === 'gruppeMannschaft' || name === 'rollenPin') await tx.insert(tab).values(stueck);
				else await tx.insert(tab).values(stueck).onConflictDoUpdate({ target: (t[name] as unknown as { id: PgColumn }).id, set });
			}
		}
		// Offline in der Halle neu angelegte Tore/Strafen bekommen Nummern weit hinter denen des Servers
		await tx.execute(sql`SELECT setval(pg_get_serial_sequence('spielereignis', 'id'), (SELECT COALESCE(MAX(id), 0) FROM spielereignis) + 1000000)`);
	});
}

// ---------- Live-Strom des Servers mithören ----------

const mithoeren = new Map<number, { zaehler: number; abbruch: AbortController }>();

/** Wird vom lokalen Live-Kanal aufgerufen, wenn ein Gerät im Hallen-WLAN eine Runde öffnet bzw. schließt. */
export function liveBedarf(rundeId: number, an: boolean) {
	if (!istHalle()) return;
	const m = mithoeren.get(rundeId);
	if (an) {
		if (m) m.zaehler++;
		else {
			const abbruch = new AbortController();
			mithoeren.set(rundeId, { zaehler: 1, abbruch });
			void hoeren(rundeId, abbruch.signal);
		}
	} else if (m && --m.zaehler <= 0) {
		m.abbruch.abort();
		mithoeren.delete(rundeId);
	}
}

async function hoeren(rundeId: number, signal: AbortSignal) {
	while (!signal.aborted) {
		try {
			const r = await fetch(`${serverUrl()}/api/runden/${rundeId}/live`, { headers: { accept: 'text/event-stream' }, signal });
			if (!r.ok || !r.body) throw new Error(`Live ${r.status}`);
			const leser = r.body.pipeThrough(new TextDecoderStream()).getReader();
			let puffer = '';
			for (;;) {
				const { value, done } = await leser.read();
				if (done) break;
				puffer += value;
				let ende: number;
				while ((ende = puffer.indexOf('\n\n')) >= 0) {
					const block = puffer.slice(0, ende);
					puffer = puffer.slice(ende + 2);
					const art = /^event: (.+)$/m.exec(block)?.[1];
					const daten = /^data: (.+)$/m.exec(block)?.[1];
					if (art === 'stand') void abgleichen();
					// Signale vom Server nur weitergeben, solange der Server die Uhr führt
					else if (art === 'signal' && daten && istOnline()) senden(rundeId, JSON.parse(daten) as LiveNachricht);
				}
			}
		} catch {
			/* Verbindung weg – gleich nochmals versuchen */
		}
		if (!signal.aborted) await new Promise((r) => setTimeout(r, 3000));
	}
}

// ---------- Eingaben ----------

/** Ohne Internet erlaubt: alles, was nur ein einzelnes Spiel betrifft. Planung, Benutzer und Disqualifikation nur mit Server. */
export function offlineErlaubt(route: string | null, url: URL) {
	if (route === '/api/spiele/[id]') return true;
	if (route === '/runden/[id]/spielplan') return !/[?&]\/(disqualifizieren|dqAufheben)\b/.test(url.search);
	return false;
}

export function offlineAbgelehnt(request: Request, url: URL) {
	const text = 'Ohne Internet geht in der Halle nur der Spielbetrieb (Uhr, Tore, Strafen, Ergebnisse, Korrekturen einzelner Spiele). Planung, Benutzer und Disqualifikation bitte später.';
	if (url.pathname.startsWith('/api/')) return Response.json({ fehler: text }, { status: 503 });
	if (request.headers.get('x-sveltekit-action')) return Response.json({ type: 'error', error: { message: text } }, { status: 503 });
	return new Response(text, { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

/** Leitet eine Schreib-Anfrage im Namen der angemeldeten Person an den Server weiter und gleicht danach ab.
 *  null = Server nicht erreichbar (der Laptop ist dann offline und erledigt die Eingabe selbst). */
export async function weiterleiten(request: Request, url: URL, wer: Angemeldet): Promise<Response | null> {
	const kopf = new Headers(auth());
	for (const k of ['content-type', 'accept', 'x-sveltekit-action']) {
		const v = request.headers.get(k);
		if (v) kopf.set(k, v);
	}
	kopf.set('origin', serverUrl());
	// Person für den Server: Benutzerkonto per E-Mail, bei PIN-Anmeldung Name und Rolle (der Server vertraut dem Laptop über den Schlüssel)
	const person = wer.pin ? { pin: { name: wer.name.replace(/ \(PIN\)$/, ''), rolle: wer.rolle } } : { email: wer.email };
	kopf.set('x-radball-akteur', Buffer.from(JSON.stringify(person)).toString('base64url'));
	let antwort: Response;
	try {
		antwort = await fetch(`${serverUrl()}${url.pathname}${url.search}`, {
			method: request.method,
			headers: kopf,
			body: await request.clone().arrayBuffer(), // Kopie: bei fehlender Verbindung braucht der Laptop die Anfrage noch selbst
			redirect: 'manual',
			signal: AbortSignal.timeout(6000)
		});
	} catch (e) {
		await offlineGehen((e as Error).message);
		return null;
	}
	await abgleichen(); // damit die Geräte in der Halle sofort den neuen Stand sehen
	const raus = new Headers();
	for (const k of ['content-type', 'location', 'cache-control']) {
		const v = antwort.headers.get(k);
		if (v) raus.set(k, v);
	}
	const ohneInhalt = [101, 204, 205, 304].includes(antwort.status); // diese Antworten dürfen keinen Inhalt haben
	return new Response(ohneInhalt ? null : await antwort.arrayBuffer(), { status: antwort.status, headers: raus });
}

// ---------- Start ----------

let gestartet = false;
export function halleStarten() {
	if (!istHalle() || gestartet) return;
	gestartet = true;
	if (!serverUrl() || syncToken().length < 24) {
		console.error('[Halle] SERVER_URL und SYNC_TOKEN (mind. 24 Zeichen) müssen gesetzt sein.');
		return;
	}
	console.log(`[Halle] Hallen-Laptop spiegelt ${serverUrl()}`);
	setzeBedarfsMelder(liveBedarf);
	// bis zum ersten erfolgreichen Abgleich gilt der Laptop als offline (er könnte ohne Internet gestartet worden sein)
	setzeOnline(false);
	const takt = async () => {
		await abgleichen();
		setTimeout(takt, TAKT_MS);
	};
	void takt();
}

