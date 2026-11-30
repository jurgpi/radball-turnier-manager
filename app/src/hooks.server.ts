import { error, json, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { darf, ROLLEN, istRolle, type Recht } from '#lib/rollen.ts';
import { sitzungLesen } from '#lib/server/auth.ts';
import { alsAkteur, SYSTEM } from '#lib/server/akteur.ts';

// Welches Recht braucht eine Route? null = öffentlich (Anzeigetafel, Tabellen, Live-Strom, Anmeldung).
function benoetigt(e: RequestEvent): Recht | null {
	const route = e.route.id;
	const schreibt = e.request.method !== 'GET' && e.request.method !== 'HEAD';
	if (route === null) return null; // unbekannte Pfade → 404 durch SvelteKit
	if (route.startsWith('/login') || route.startsWith('/auth') || route === '/logout') return null;
	const oeffentlich = ['/runden/[id]/tafel', '/runden/[id]/tabellen', '/runden/[id]/info', '/runden/[id]/fan', '/runden/[id]/fan/manifest.webmanifest', '/runden/[id]/qr.svg', '/api/runden/[id]/live', '/api/version'];
	if (oeffentlich.includes(route)) return null;
	if (route === '/runden/[id]/gericht' || route === '/api/spiele/[id]') return 'gericht';
	if (route === '/runden/[id]/spielplan') return schreibt ? 'ergebnisse' : 'ansehen';
	if (route.startsWith('/benutzer') || route.startsWith('/protokoll')) return 'verwaltung';
	return schreibt ? 'planung' : 'ansehen';
}

export const handle: Handle = async ({ event, resolve }) => {
	const b = await sitzungLesen(event.cookies, event.url.protocol === 'https:');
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
	return alsAkteur(b ? { name: b.name, rolle: b.rolle } : SYSTEM, () => resolve(event));
};

// Unerwartete Fehler ins Server-Protokoll schreiben (lokal: Konsole, auf Azure: Log Analytics).
// Nach außen geht nur eine allgemeine Meldung, keine Details. Erwartete Fehler (404, 403 …) behalten ihre Meldung.
export const handleError: HandleServerError = ({ kind, error, event }) => {
	if (kind !== 'unknown') return;
	console.error(`[Fehler] ${event.request.method} ${event.url.pathname}`, error);
	return { message: 'Es ist ein Fehler aufgetreten.' };
};
