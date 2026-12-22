import { error, json, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit/hooks';
import { and, eq } from 'drizzle-orm';
import { darf, ROLLEN, istRolle, type Recht } from '#lib/rollen.ts';
import { PIN_ROLLEN, sitzungLesen, type Angemeldet } from '#lib/server/auth.ts';
import { alsAkteur, SYSTEM } from '#lib/server/akteur.ts';
import { getDb, schema as t } from '#lib/server/db/index.ts';
import { istHalle, istOnline } from '#lib/server/modus.ts';
import { schluesselOk } from '#lib/server/sync.ts';

// Welches Recht braucht eine Route? null = öffentlich (Anzeigetafel, Tabellen, Live-Strom, Anmeldung).
function benoetigt(e: RequestEvent): Recht | null {
	const route = e.route.id;
	const schreibt = e.request.method !== 'GET' && e.request.method !== 'HEAD';
	if (route === null) return null; // unbekannte Pfade → 404 durch SvelteKit
	if (route === '/auth/halle') return 'ansehen'; // Server: Anmeldung für den Hallen-Laptop bestätigen (nur angemeldet)
	if (route.startsWith('/login') || route.startsWith('/auth') || route === '/logout') return null;
	const oeffentlich = ['/einladung/[token]', '/runden/[id]/tafel', '/runden/[id]/tabellen', '/runden/[id]/info', '/runden/[id]/fan', '/runden/[id]/fan/manifest.webmanifest', '/runden/[id]/qr.svg', '/api/runden/[id]/live', '/api/version', '/api/sync/daten', '/api/sync/hoch', '/halle', '/api/push'];
	if (oeffentlich.includes(route)) return null;
	if (route === '/runden/[id]/gericht' || route === '/api/spiele/[id]') return 'gericht';
	if (route === '/runden/[id]/spielplan') return schreibt ? 'ergebnisse' : 'ansehen';
	if (route.startsWith('/benutzer') || route.startsWith('/protokoll')) return 'verwaltung';
	return schreibt ? 'planung' : 'ansehen';
}

/** Server: vom Hallen-Laptop weitergeleitete Eingabe – Laptop weist sich mit dem Sync-Schlüssel aus, die Person per E-Mail. */
async function akteurVomLaptop(e: RequestEvent): Promise<Angemeldet | null> {
	const kopf = e.request.headers.get('x-radball-akteur');
	if (!kopf || istHalle() || !schluesselOk(e.request.headers.get('authorization'))) return null;
	try {
		const p = JSON.parse(Buffer.from(kopf, 'base64url').toString('utf8')) as { email?: string; pin?: { name: string; rolle: string } };
		// Notfall-Anmeldung mit Rollen-PIN am Laptop: Name und Rolle (nur PIN-Rollen, nie Administration)
		if (p.pin) {
			const name = String(p.pin.name ?? '').trim().slice(0, 40);
			return name && (PIN_ROLLEN as readonly string[]).includes(p.pin.rolle) ? { id: 0, name: `${name} (PIN)`, email: '', rolle: p.pin.rolle, pin: true } : null;
		}
		const email = String(p.email ?? '');
		const db = await getDb();
		const b = await db.query.benutzer.findFirst({ where: and(eq(t.benutzer.email, String(email).toLowerCase()), eq(t.benutzer.aktiv, true)) });
		return b ? { id: b.id, name: b.name, email: b.email, rolle: b.rolle } : null;
	} catch {
		return null;
	}
}

/** Laptop: Schreibzugriffe gehen an den Server – außer An-/Abmeldung, die bleiben auf dem Laptop. */
const bleibtLokal = (route: string | null) => !route || route.startsWith('/login') || route.startsWith('/auth') || route === '/logout';

export const init: ServerInit = async () => {
	if (istHalle()) (await import('#lib/server/halle.ts')).halleStarten();
	else (await import('#lib/server/push.ts')).pushStarten(); // Erinnerungen der Fan-App (nur am Server)
};

export const handle: Handle = async ({ event, resolve }) => {
	const b = (await akteurVomLaptop(event)) ?? (await sitzungLesen(event.cookies, event.url.protocol === 'https:'));
	event.locals.benutzer = b;

	const recht = benoetigt(event);
	if (recht) {
		const api = event.route.id?.startsWith('/api/') ?? false;
		if (!b) {
			if (api) return json({ fehler: 'Bitte zuerst anmelden.' }, { status: 401 });
			if (event.request.method === 'GET') redirect(303, `/login?ziel=${encodeURIComponent(event.url.pathname + event.url.search)}`);
			error(401, 'Bitte zuerst anmelden.');
		}
		if (!darf(b.rolle, recht)) {
			const msg = `Dafür fehlt die Berechtigung (deine Rolle: ${istRolle(b.rolle) ? ROLLEN[b.rolle] : b.rolle}).`;
			if (api) return json({ fehler: msg }, { status: 403 });
			error(403, msg);
		}
	}
	if (istHalle() && b && event.request.method !== 'GET' && event.request.method !== 'HEAD' && !bleibtLokal(event.route.id)) {
		const halle = await import('#lib/server/halle.ts');
		// mit Internet: an den Server; ohne (oder wenn er gerade nicht antwortet): Spielbetrieb hier in der Halle
		const antwort = istOnline() ? await halle.weiterleiten(event.request, event.url, b) : null;
		if (antwort) return antwort;
		if (!halle.offlineErlaubt(event.route.id, event.url)) return halle.offlineAbgelehnt(event.request, event.url);
	}
	return alsAkteur(b ? { name: b.name, rolle: b.rolle } : SYSTEM, () => resolve(event));
};

// Unerwartete Fehler ins Server-Protokoll schreiben (lokal: Konsole, auf Azure: Log Analytics).
// Nach außen geht nur eine allgemeine Meldung, keine Details. Erwartete Fehler (404, 403 …) behalten ihre Meldung.
export const handleError: HandleServerError = ({ kind, error, event }) => {
	if (kind !== 'unknown') return;
	console.error(`[Fehler] ${event.request.method} ${event.url.pathname}`, error);
	return { message: 'Es ist ein Fehler aufgetreten.' };
};
