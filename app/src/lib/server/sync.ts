// Abgleich Server ⇄ Hallen-Laptop, Serverseite und gemeinsame Hilfen:
// - Schlüssel prüfen (SYNC_TOKEN, nur Server und Laptop kennen ihn)
// - alle Turnierdaten für den Laptop zusammenstellen
// - kurzlebige, signierte Anmelde-Bestätigung für die Anmeldung am Laptop
import { createHmac, timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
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
export const SYNC_TABELLEN = ['bewerb', 'runde', 'pausenblock', 'gruppe', 'mannschaft', 'gruppeMannschaft', 'spiel', 'spielereignis', 'benutzer', 'rollenPin'] as const;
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

// ---------- In der Halle geänderte Spiele übernehmen (Laptop → Server) ----------

export type HochDaten = {
	spiele: {
		id: number;
		/** Änderungszähler des Servers, auf dem die Halle aufgebaut hat */
		basisRev: number;
		werte: {
			status: string; phase: string; toreHeim: number; toreGast: number; gelaufenMs: number; laeuftSeit: number | null; pauseSeit: number | null;
			anpfiff: number | null; abpfiff: number | null; gestrichen: boolean; nichtAngetreten: string | null; wertung: string | null;
			/** Grümpelturnier; fehlt bei älteren Laptop-Versionen */
			ko?: { heimId: number | null; gastId: number | null; heimFest: boolean; gastFest: boolean; entscheidung: string | null; viererHeim: number | null; viererGast: number | null };
		};
		ereignisse: { art: string; seite: string; detail: string | null; halbzeit: number; spielzeitMs: number; zeit: string }[];
	}[];
	protokoll: { uid: string; zeit: string; benutzer: string; rolle: string; typ: string; text: string; daten: unknown }[];
};

/** Je Spiel gewinnt der Stand aus der Halle. Wurde das Spiel inzwischen auch am Server geändert, steht das als Konflikt im Protokoll. */
export async function hochUebernehmen(d: HochDaten) {
	const db = await getDb();
	const { mitSeiten, protokoll } = await import('./turnier.ts');
	const { finalrundenFuellen } = await import('./ko.ts');
	const { zeitgeberPlanen } = await import('./uhr.ts');
	const { senden } = await import('./live.ts');
	const { HALLE } = await import('./akteur.ts');
	const runden = new Set<number>();
	let konflikte = 0;
	for (const s of d.spiele) {
		const roh = await db.query.spiel.findFirst({ where: eq(t.spiel.id, s.id), with: { gruppe: true, heim: true, gast: true } });
		const vorher = roh && mitSeiten(roh);
		const name = vorher ? `${vorher.gruppe.name} ${vorher.titel} ${vorher.heim.name} – ${vorher.gast.name}` : `Spiel ${s.id}`;
		if (!vorher) {
			konflikte++;
			await protokoll('sync.konflikt', `Konflikt: ${name} aus der Halle gibt es am Server nicht mehr – Hallen-Stand verworfen`, { spielId: s.id }, HALLE);
			continue;
		}
		if (vorher.rev !== s.basisRev) {
			konflikte++;
			await protokoll(
				'sync.konflikt',
				`Konflikt: ${name} wurde während der Offline-Zeit auch am Server geändert (vorher ${vorher.toreHeim} : ${vorher.toreGast}) – Stand aus der Halle übernommen (${s.werte.toreHeim} : ${s.werte.toreGast})`,
				{ spielId: s.id },
				HALLE
			);
		}
		const w = s.werte;
		await db.transaction(async (tx) => {
			await tx
				.update(t.spiel)
				.set({
					status: w.status, phase: w.phase, toreHeim: w.toreHeim, toreGast: w.toreGast, gelaufenMs: w.gelaufenMs, laeuftSeit: w.laeuftSeit,
					pauseSeit: w.pauseSeit, anpfiff: w.anpfiff, abpfiff: w.abpfiff, gestrichen: w.gestrichen, nichtAngetreten: w.nichtAngetreten, wertung: w.wertung,
					...(w.ko && vorher.gruppe.art === 'ko' ? w.ko : {})
				})
				.where(eq(t.spiel.id, s.id));
			await tx.delete(t.spielereignis).where(eq(t.spielereignis.spielId, s.id));
			if (s.ereignisse.length)
				await tx.insert(t.spielereignis).values(s.ereignisse.map((e) => ({ ...e, spielId: s.id, zeit: new Date(e.zeit) })));
		});
		await zeitgeberPlanen(s.id); // eine laufende Uhr führt ab jetzt wieder der Server
		runden.add(vorher.gruppe.rundeId);
	}
	// Protokolleinträge aus der Halle (doppelt übertragene werden an der uid erkannt)
	if (d.protokoll.length)
		await db
			.insert(t.ereignis)
			.values(d.protokoll.map((p) => ({ ...p, zeit: new Date(p.zeit), daten: { ...((p.daten as object | null) ?? {}), halle: true } })))
			.onConflictDoNothing({ target: t.ereignis.uid });
	if (d.spiele.length) await protokoll('sync.halle', `Hallen-Laptop: ${d.spiele.length} Spiele übernommen${konflikte ? `, ${konflikte} Konflikte` : ''}`, null, HALLE);
	for (const r of runden) {
		await finalrundenFuellen(r);
		senden(r, { typ: 'stand' });
	}
	return { spiele: d.spiele.length, konflikte };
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
