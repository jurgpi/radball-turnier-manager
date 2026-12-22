// Anmeldung: Google (OpenID Connect, Code-Flow mit PKCE) und Sitzungen per Cookie.
// Zugang hat nur, wer in der Benutzerverwaltung eingetragen und aktiv ist. ADMIN_EMAILS legt beim ersten Anmelden Administratoren an.
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
const env = process.env; // zur Laufzeit gelesen (Azure: Umgebungsvariablen/Secrets)
import { and, eq, gt } from 'drizzle-orm';
import { getDb } from './db/index.ts';
import * as t from './db/schema.ts';

/** pin: Notfall-Anmeldung mit Rollen-PIN am Hallen-Laptop (kein Benutzerkonto, id 0) */
export type Angemeldet = { id: number; name: string; email: string; rolle: string; pin?: boolean };

const COOKIE = 'sitzung';
const DAUER_MS = 30 * 24 * 3600_000;
const zufall = (n = 32) => randomBytes(n).toString('base64url');
const hash = (s: string) => createHash('sha256').update(s).digest('hex');

export const googleAktiv = () => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

// ---------- Sitzungen ----------

export async function sitzungAnlegen(benutzerId: number, cookies: Cookies, sicher: boolean) {
	const db = await getDb();
	const token = zufall();
	const ablauf = new Date(Date.now() + DAUER_MS);
	await db.insert(t.sitzung).values({ id: hash(token), benutzerId, ablauf });
	cookies.set(COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', secure: sicher, expires: ablauf });
}

export async function sitzungLesen(cookies: Cookies, sicher: boolean): Promise<Angemeldet | null> {
	const token = cookies.get(COOKIE);
	if (!token) return null;
	const db = await getDb();
	const [s] = await db.select().from(t.sitzung).where(and(eq(t.sitzung.id, hash(token)), gt(t.sitzung.ablauf, new Date())));
	const weg = () => {
		cookies.delete(COOKIE, { path: '/' });
		return null;
	};
	if (!s) return weg();
	// Notfall-Anmeldung mit Rollen-PIN: gilt nur, solange die PIN unverändert ist
	if (s.benutzerId === null) {
		const pin = s.pinRolle ? await db.query.rollenPin.findFirst({ where: eq(t.rollenPin.rolle, s.pinRolle) }) : undefined;
		if (!pin || !s.pinName || !s.pinStand || pin.geaendert.getTime() !== s.pinStand.getTime()) return weg();
		return { id: 0, name: `${s.pinName} (PIN)`, email: '', rolle: pin.rolle, pin: true };
	}
	const z = await db.query.benutzer.findFirst({ where: and(eq(t.benutzer.id, s.benutzerId), eq(t.benutzer.aktiv, true)) });
	if (!z) return weg();
	// gleitend verlängern, wenn weniger als die Hälfte übrig ist
	if (s.ablauf.getTime() - Date.now() < DAUER_MS / 2) {
		const ablauf = new Date(Date.now() + DAUER_MS);
		await db.update(t.sitzung).set({ ablauf }).where(eq(t.sitzung.id, s.id));
		cookies.set(COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', secure: sicher, expires: ablauf });
	}
	return { id: z.id, name: z.name, email: z.email, rolle: z.rolle };
}

// ---------- Rollen-PIN (Notfall-Anmeldung am Hallen-Laptop) ----------

/** Rollen, für die es eine PIN geben darf – bewusst nicht die Administration. */
export const PIN_ROLLEN = ['gericht', 'kommissaer', 'leitung'] as const;
export const PIN_DAUER_MS = 16 * 3600_000; // ein Turniertag

export function pinHash(pin: string) {
	const salz = randomBytes(16);
	return `${salz.toString('hex')}:${scryptSync(pin, salz, 32).toString('hex')}`;
}

export function pinStimmt(pin: string, gespeichert: string) {
	const [salz, h] = gespeichert.split(':');
	if (!salz || !h) return false;
	const ist = scryptSync(pin, Buffer.from(salz, 'hex'), 32);
	const soll = Buffer.from(h, 'hex');
	return ist.length === soll.length && timingSafeEqual(ist, soll);
}

export async function pinSitzungAnlegen(name: string, rolle: string, pinStand: Date, cookies: Cookies, sicher: boolean) {
	const db = await getDb();
	const token = zufall();
	const ablauf = new Date(Date.now() + PIN_DAUER_MS);
	await db.insert(t.sitzung).values({ id: hash(token), benutzerId: null, ablauf, pinName: name, pinRolle: rolle, pinStand });
	cookies.set(COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', secure: sicher, expires: ablauf });
}

export async function sitzungBeenden(cookies: Cookies) {
	const token = cookies.get(COOKIE);
	if (token) await (await getDb()).delete(t.sitzung).where(eq(t.sitzung.id, hash(token)));
	cookies.delete(COOKIE, { path: '/' });
}

/** Benutzer zur (bestätigten) E-Mail suchen; Administratoren aus ADMIN_EMAILS werden beim ersten Mal angelegt. */
export async function benutzerZurEmail(emailRoh: string, nameGoogle: string) {
	const db = await getDb();
	const email = emailRoh.trim().toLowerCase();
	let b = await db.query.benutzer.findFirst({ where: eq(t.benutzer.email, email) });
	const admins = (env.ADMIN_EMAILS ?? '').split(/[,;\s]+/).map((x: string) => x.trim().toLowerCase()).filter(Boolean);
	if (!b && admins.includes(email)) {
		[b] = await db.insert(t.benutzer).values({ name: nameGoogle || email, email, rolle: 'admin' }).returning();
	}
	if (!b || !b.aktiv) return null;
	await db.update(t.benutzer).set({ letzteAnmeldung: new Date() }).where(eq(t.benutzer.id, b.id));
	return b;
}

// ---------- Google ----------

const OAUTH_COOKIE = 'oauth';

export function sichererZiel(ziel: string | null | undefined) {
	return ziel && ziel.startsWith('/') && !ziel.startsWith('//') && !ziel.startsWith('/\\') ? ziel : '/';
}

export function googleUmleitung(origin: string, ziel: string, cookies: Cookies, sicher: boolean, einladung = '') {
	const state = zufall(16);
	const nonce = zufall(16);
	const verifier = zufall(48);
	cookies.set(OAUTH_COOKIE, JSON.stringify({ state, nonce, verifier, ziel: sichererZiel(ziel), einladung }), {
		path: '/auth',
		httpOnly: true,
		sameSite: 'lax',
		secure: sicher,
		maxAge: 600
	});
	const p = new URLSearchParams({
		client_id: env.GOOGLE_CLIENT_ID ?? '',
		redirect_uri: `${origin}/auth/google/callback`,
		response_type: 'code',
		scope: 'openid email profile',
		state,
		nonce,
		code_challenge: createHash('sha256').update(verifier).digest('base64url'),
		code_challenge_method: 'S256',
		prompt: 'select_account'
	});
	return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

export class AnmeldeFehler extends Error {}

/** Rückkehr von Google prüfen und E-Mail/Name liefern. Das ID-Token kommt direkt vom Token-Endpunkt (TLS, mit Client-Secret), daher genügt die Prüfung der Angaben darin. */
export async function googleRueckkehr(url: URL, cookies: Cookies) {
	const roh = cookies.get(OAUTH_COOKIE);
	cookies.delete(OAUTH_COOKIE, { path: '/auth' });
	if (!roh) throw new AnmeldeFehler('Anmeldung abgelaufen – bitte noch einmal versuchen.');
	const o = JSON.parse(roh) as { state: string; nonce: string; verifier: string; ziel: string; einladung?: string };
	if (url.searchParams.get('error')) throw new AnmeldeFehler('Anmeldung bei Google abgebrochen.');
	if (url.searchParams.get('state') !== o.state) throw new AnmeldeFehler('Ungültige Anmeldung (state).');
	const code = url.searchParams.get('code');
	if (!code) throw new AnmeldeFehler('Kein Code von Google erhalten.');

	const antwort = await fetch('https://oauth2.googleapis.com/token', {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			code,
			client_id: env.GOOGLE_CLIENT_ID ?? '',
			client_secret: env.GOOGLE_CLIENT_SECRET ?? '',
			redirect_uri: `${url.origin}/auth/google/callback`,
			grant_type: 'authorization_code',
			code_verifier: o.verifier
		})
	});
	if (!antwort.ok) {
		console.error('[Anmeldung] Token-Abruf fehlgeschlagen', antwort.status, await antwort.text());
		throw new AnmeldeFehler('Google hat die Anmeldung nicht bestätigt.');
	}
	const { id_token } = (await antwort.json()) as { id_token?: string };
	const teil = id_token?.split('.')[1];
	if (!teil) throw new AnmeldeFehler('Antwort von Google unvollständig.');
	const c = JSON.parse(Buffer.from(teil, 'base64url').toString('utf8')) as {
		iss: string; aud: string; exp: number; nonce?: string; email?: string; email_verified?: boolean; name?: string;
	};
	const gueltig =
		(c.iss === 'https://accounts.google.com' || c.iss === 'accounts.google.com') &&
		c.aud === env.GOOGLE_CLIENT_ID &&
		c.exp * 1000 > Date.now() &&
		c.nonce === o.nonce;
	if (!gueltig) throw new AnmeldeFehler('Antwort von Google ungültig.');
	if (!c.email || !c.email_verified) throw new AnmeldeFehler('Das Google-Konto hat keine bestätigte E-Mail-Adresse.');
	return { email: c.email, name: c.name ?? '', ziel: o.ziel, einladung: o.einladung ?? '' };
}
