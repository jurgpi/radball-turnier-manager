// Hallen-Laptop: spiegelt den Server und leitet Eingaben an ihn weiter (Stufe 1 – mit Internet).
// - Abgleich: alle paar Sekunden und sofort nach jeder Eingabe die Turnierdaten vom Server holen und lokal speichern.
// - Live: für jede Runde, die im Hallen-WLAN offen ist, den Live-Strom des Servers mithören (Stand + Signale wie Halbzeit).
// - Eingaben: Schreibzugriffe gehen im Namen der angemeldeten Person an den Server; danach sofort abgleichen.
import { getTableColumns, notInArray, sql, type Column } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { getDb, schema as t } from './db/index.ts';
import { senden, setzeBedarfsMelder, type LiveNachricht } from './live.ts';
import { istHalle, serverUrl, setzeZeitVersatz, syncToken } from './modus.ts';
import { SYNC_TABELLEN, type SyncDaten } from './sync.ts';

const TAKT_MS = 5000;

export const verbindung = {
	online: false,
	letzterAbgleich: 0,
	fehler: '' as string
};

const auth = () => ({ authorization: `Bearer ${syncToken()}` });

// ---------- Daten vom Server übernehmen ----------

let letzterInhalt = '';
let laeuft: Promise<boolean> | null = null;

/** Holt die Daten vom Server und übernimmt Änderungen. true = erfolgreich. Gleichzeitige Aufrufe teilen sich einen Abruf. */
export function abgleichen(): Promise<boolean> {
	laeuft ??= abrufen().finally(() => (laeuft = null));
	return laeuft;
}

async function abrufen(): Promise<boolean> {
	try {
		const t0 = Date.now();
		const r = await fetch(`${serverUrl()}/api/sync/daten`, { headers: auth(), signal: AbortSignal.timeout(8000) });
		if (!r.ok) throw new Error(`Server antwortet ${r.status}`);
		const text = await r.text();
		const t1 = Date.now();
		const daten = JSON.parse(text) as SyncDaten;
		setzeZeitVersatz(daten.serverZeit - Math.round((t0 + t1) / 2));
		const inhalt = JSON.stringify(daten.tabellen);
		if (inhalt !== letzterInhalt) {
			await uebernehmen(daten);
			letzterInhalt = inhalt;
			const db = await getDb();
			for (const r of await db.select({ id: t.runde.id }).from(t.runde)) senden(r.id, { typ: 'stand' });
		}
		verbindung.online = true;
		verbindung.fehler = '';
		verbindung.letzterAbgleich = Date.now();
		return true;
	} catch (e) {
		if (verbindung.online) console.warn('[Halle] Server nicht erreichbar:', (e as Error).message);
		verbindung.online = false;
		verbindung.fehler = (e as Error).message;
		return false;
	}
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
		// erst Kinder entfernen, die es am Server nicht mehr gibt …
		for (const name of [...SYNC_TABELLEN].reverse()) {
			const tab = t[name] as PgTable;
			const zeilen = daten.tabellen[name] ?? [];
			if (name === 'gruppeMannschaft') await tx.delete(t.gruppeMannschaft);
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
			const zeilen = wandeln(tab, daten.tabellen[name] ?? []);
			if (!zeilen.length) continue;
			const spalten = Object.entries(getTableColumns(tab)) as [string, Column][];
			const vorhanden = new Set(Object.keys(zeilen[0]));
			const set = Object.fromEntries(spalten.filter(([k]) => vorhanden.has(k) && k !== 'id').map(([k, c]) => [k, sql.raw(`excluded."${c.name}"`)]));
			for (let i = 0; i < zeilen.length; i += 200) {
				const stueck = zeilen.slice(i, i + 200);
				if (name === 'gruppeMannschaft') await tx.insert(tab).values(stueck);
				else await tx.insert(tab).values(stueck).onConflictDoUpdate({ target: (t[name] as unknown as { id: PgColumn }).id, set });
			}
		}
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
					else if (art === 'signal' && daten) senden(rundeId, JSON.parse(daten) as LiveNachricht);
				}
			}
		} catch {
			/* Verbindung weg – gleich nochmals versuchen */
		}
		if (!signal.aborted) await new Promise((r) => setTimeout(r, 3000));
	}
}

// ---------- Eingaben an den Server weiterleiten ----------

/** Leitet eine Schreib-Anfrage im Namen der angemeldeten Person an den Server weiter und gleicht danach ab. */
export async function weiterleiten(request: Request, url: URL, email: string): Promise<Response> {
	const kopf = new Headers(auth());
	for (const k of ['content-type', 'accept', 'x-sveltekit-action']) {
		const v = request.headers.get(k);
		if (v) kopf.set(k, v);
	}
	kopf.set('origin', serverUrl());
	kopf.set('x-radball-akteur', Buffer.from(JSON.stringify({ email })).toString('base64url'));
	let antwort: Response;
	try {
		antwort = await fetch(`${serverUrl()}${url.pathname}${url.search}`, {
			method: request.method,
			headers: kopf,
			body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer(),
			redirect: 'manual',
			signal: AbortSignal.timeout(10_000)
		});
	} catch {
		verbindung.online = false;
		const text = 'Keine Verbindung zum Server – die Eingabe wurde nicht gespeichert. Bitte nochmals versuchen.';
		if (url.pathname.startsWith('/api/')) return Response.json({ fehler: text }, { status: 503 });
		if (request.headers.get('x-sveltekit-action')) return Response.json({ type: 'error', error: { message: text } }, { status: 503 });
		return new Response(text, { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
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
	const takt = async () => {
		await abgleichen();
		setTimeout(takt, TAKT_MS);
	};
	void takt();
}
