// Erinnerungen der Fan-App (Web Push): 10 Minuten vor dem Spiel einer Lieblingsmannschaft – auch bei geschlossener App.
// Nur am Server (nicht am Hallen-Laptop) und nur, wenn die Schlüssel (VAPID) eingerichtet sind.
// Gespeichert wird je Gerät nur die anonyme Push-Adresse und die Mannschafts-Ids der Favoriten.
import webpush from 'web-push';
import { and, eq, inArray } from 'drizzle-orm';
import { tagesMinuten } from '#lib/domain/ablauf.ts';
import { hhmm, uhrzeit } from '#lib/domain/zeitplan.ts';
import { getDb, schema as t } from './db/index.ts';
import { istHalle } from './modus.ts';
import { prognose } from './ablauf.ts';
import { ladeRunde } from './turnier.ts';

const VORLAUF_MIN = 10;

export const pushSchluessel = () => (istHalle() ? '' : (process.env.VAPID_PUBLIC ?? ''));
export const pushAktiv = () => !!(pushSchluessel() && process.env.VAPID_PRIVATE);

let eingerichtet = false;
function einrichten() {
	if (eingerichtet) return;
	// Absender-Angabe für die Push-Dienste: muss https: oder mailto: sein (lokal ist die App-Adresse http:)
	const absender = /^(https:|mailto:)/.test(process.env.VAPID_SUBJECT ?? '') ? process.env.VAPID_SUBJECT! : 'https://turnier-manager-dev.rv-sulz.at';
	webpush.setVapidDetails(absender, process.env.VAPID_PUBLIC!, process.env.VAPID_PRIVATE!);
	eingerichtet = true;
}

export type AboEingabe = { endpoint: string; keys: { p256dh: string; auth: string } };

export function aboGueltig(a: unknown): a is AboEingabe {
	const x = a as AboEingabe;
	return (
		!!x && typeof x.endpoint === 'string' && /^https:\/\/\S+$/.test(x.endpoint) && x.endpoint.length < 1000 &&
		typeof x.keys?.p256dh === 'string' && x.keys.p256dh.length < 200 && typeof x.keys?.auth === 'string' && x.keys.auth.length < 100
	);
}

export async function aboSpeichern(a: AboEingabe, mannschaften: number[]) {
	const db = await getDb();
	const ids = [...new Set(mannschaften.filter((m) => Number.isInteger(m) && m > 0))].slice(0, 50);
	await db
		.insert(t.pushAbo)
		.values({ endpoint: a.endpoint, p256dh: a.keys.p256dh, auth: a.keys.auth, mannschaften: ids })
		.onConflictDoUpdate({ target: t.pushAbo.endpoint, set: { p256dh: a.keys.p256dh, auth: a.keys.auth, mannschaften: ids, geaendert: new Date() } });
}

export async function aboLoeschen(endpoint: string) {
	await (await getDb()).delete(t.pushAbo).where(eq(t.pushAbo.endpoint, endpoint));
}

/** Heutiges Datum in Wien als JJJJ-MM-TT. */
const heute = (tage = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Vienna' }).format(new Date(Date.now() + tage * 86_400_000));

/** Jede Minute: Spiele, die in den nächsten 10 Minuten beginnen (laut Prognose), und Geräte mit passenden Favoriten. */
export async function erinnerungenPruefen() {
	if (!pushAktiv()) return;
	einrichten();
	const db = await getDb();
	const abos = await db.select().from(t.pushAbo);
	if (!abos.length) return;
	// auch die Runde von gestern: ein Abendturnier kann bis nach Mitternacht dauern
	const runden = await db.select({ id: t.runde.id, datum: t.runde.datum }).from(t.runde).where(inArray(t.runde.datum, [heute(), heute(-1)]));
	for (const { id, datum } of runden) {
		const r = await ladeRunde(id);
		if (!r) continue;
		const jetzt = tagesMinuten(Date.now(), hhmm(r.beginn));
		if ((datum === heute()) === jetzt >= 1440) continue; // nach Mitternacht zählt nur das Turnier vom Vortag
		const p = prognose(r);
		const bald = r.gruppen.flatMap((g) =>
			g.spiele
				.filter((s) => s.status === 'geplant' && !s.gestrichen && !s.nichtAngetreten)
				.map((s) => ({ s, g, beginn: p.get(s.id)?.start ?? s.start }))
				.filter((x) => x.beginn - jetzt > 0 && x.beginn - jetzt <= VORLAUF_MIN)
		);
		if (!bald.length) continue;
		const schon = await db
			.select()
			.from(t.pushGesendet)
			.where(inArray(t.pushGesendet.spielId, bald.map((x) => x.s.id)));
		for (const { s, g, beginn } of bald) {
			for (const abo of abos) {
				const favs = abo.mannschaften ?? [];
				if (!favs.includes(s.heimId) && !favs.includes(s.gastId)) continue;
				if (schon.some((x) => x.aboId === abo.id && x.spielId === s.id)) continue;
				const minuten = Math.max(1, Math.round(beginn - jetzt));
				const nachricht = {
					title: `In ${minuten} Minuten: ${s.heim.name} – ${s.gast.name}`,
					body: `Anpfiff ca. ${uhrzeit(Math.round(beginn))} · ${g.name}${r.felder > 1 ? ` · Feld ${s.feld}` : ''} · ${r.ort}`,
					url: `/runden/${r.id}/fan`,
					tag: `spiel-${s.id}`
				};
				// zuerst vormerken, damit bei einem Fehler nicht jede Minute neu versucht wird
				await db.insert(t.pushGesendet).values({ aboId: abo.id, spielId: s.id }).onConflictDoNothing();
				try {
					await webpush.sendNotification({ endpoint: abo.endpoint, keys: { p256dh: abo.p256dh, auth: abo.auth } }, JSON.stringify(nachricht), { TTL: 600 });
				} catch (e) {
					const code = (e as { statusCode?: number }).statusCode;
					// Gerät hat die Erinnerung abgeschaltet oder die App gelöscht → Anmeldung entfernen
					if (code === 404 || code === 410) await db.delete(t.pushAbo).where(and(eq(t.pushAbo.id, abo.id)));
					else console.warn('[Push] Senden fehlgeschlagen:', code ?? (e as Error).message);
				}
			}
		}
	}
}

let gestartet = false;
export function pushStarten() {
	if (gestartet || istHalle()) return;
	gestartet = true;
	if (!pushAktiv()) {
		console.log('[Push] Erinnerungen nicht eingerichtet (VAPID_PUBLIC/VAPID_PRIVATE fehlen).');
		return;
	}
	setInterval(() => void erinnerungenPruefen().catch((e) => console.error('[Push]', e)), 60_000);
	console.log('[Push] Erinnerungen der Fan-App aktiv.');
}
