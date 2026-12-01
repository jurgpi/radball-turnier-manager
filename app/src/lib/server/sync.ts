// Abgleich Server ⇄ Hallen-Laptop, Serverseite und gemeinsame Hilfen:
// - Schlüssel prüfen (SYNC_TOKEN, nur Server und Laptop kennen ihn)
// - alle Turnierdaten für den Laptop zusammenstellen
// - kurzlebige, signierte Anmelde-Bestätigung für die Anmeldung am Laptop
import { createHmac, timingSafeEqual } from 'node:crypto';
import { getDb, schema as t } from './db/index.ts';
import { syncToken } from './modus.ts';

export function schluesselOk(kopf: string | null): boolean {
	const soll = syncToken();
	if (!soll || soll.length < 24 || !kopf?.startsWith('Bearer ')) return false;
	const ist = Buffer.from(kopf.slice(7));
	const erwartet = Buffer.from(soll);
	return ist.length === erwartet.length && timingSafeEqual(ist, erwartet);
}

/** Tabellen in Einfüge-Reihenfolge (Eltern vor Kindern). Protokoll und Sitzungen bleiben auf dem jeweiligen Gerät. */
export const SYNC_TABELLEN = ['bewerb', 'runde', 'pausenblock', 'gruppe', 'mannschaft', 'gruppeMannschaft', 'spiel', 'spielereignis', 'benutzer'] as const;
export type SyncTabelle = (typeof SYNC_TABELLEN)[number];
export type SyncDaten = { serverZeit: number; tabellen: Record<SyncTabelle, Record<string, unknown>[]> };

export async function syncDaten(): Promise<SyncDaten> {
	const db = await getDb();
	const tabellen = {} as SyncDaten['tabellen'];
	for (const name of SYNC_TABELLEN) {
		const zeilen = (await db.select().from(t[name])) as Record<string, unknown>[];
		// Benutzer ohne Anmeldedaten – der Laptop braucht nur Name, E-Mail, Rolle und ob aktiv
		tabellen[name] = name === 'benutzer' ? zeilen.map(({ id, name: n, email, rolle, aktiv }) => ({ id, name: n, email, rolle, aktiv })) : zeilen;
	}
	return { serverZeit: Date.now(), tabellen };
}

// ---------- Anmelde-Bestätigung (Server → Laptop) ----------

type Bestaetigung = { email: string; state: string; exp: number };
const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');
const signatur = (inhalt: string) => createHmac('sha256', `anmeldung:${syncToken()}`).update(inhalt).digest('base64url');

export function bestaetigungErstellen(email: string, state: string) {
	const inhalt = b64(JSON.stringify({ email, state, exp: Date.now() + 120_000 } satisfies Bestaetigung));
	return `${inhalt}.${signatur(inhalt)}`;
}

export function bestaetigungPruefen(token: string, state: string): string | null {
	const [inhalt, sig] = token.split('.');
	if (!inhalt || !sig || !syncToken()) return null;
	const a = Buffer.from(sig);
	const e = Buffer.from(signatur(inhalt));
	if (a.length !== e.length || !timingSafeEqual(a, e)) return null;
	try {
		const b = JSON.parse(Buffer.from(inhalt, 'base64url').toString('utf8')) as Bestaetigung;
		return b.exp > Date.now() && b.state === state ? b.email : null;
	} catch {
		return null;
	}
}
