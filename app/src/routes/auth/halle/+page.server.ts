// Am Server: Anmeldung für einen Hallen-Laptop bestätigen. Der Laptop schickt hierher, der Server kennt die Person
// (Google-Anmeldung) und schickt eine kurzlebige, signierte Bestätigung zurück an den Laptop.
import { error, fail, redirect } from '@sveltejs/kit';
import { ROLLEN, istRolle } from '#lib/rollen.ts';
import { istHalle, syncToken } from '#lib/server/modus.ts';
import { bestaetigungErstellen } from '#lib/server/sync.ts';
import { protokoll } from '#lib/server/turnier.ts';
import type { Actions, PageServerLoad } from './$types';

function rueckAdresse(url: URL) {
	const z = url.searchParams.get('zurueck') ?? '';
	try {
		const u = new URL(z);
		if ((u.protocol === 'http:' || u.protocol === 'https:') && u.pathname === '/auth/halle/zurueck' && !u.search) return u;
	} catch {
		/* ungültig */
	}
	return null;
}

export const load: PageServerLoad = ({ url, locals }) => {
	if (istHalle() || !syncToken()) error(404, 'Hallen-Anmeldung ist hier nicht eingerichtet.');
	const zurueck = rueckAdresse(url);
	const state = url.searchParams.get('state') ?? '';
	if (!zurueck || !/^[\w-]{16,64}$/.test(state)) error(400, 'Ungültige Anfrage vom Hallen-Laptop.');
	const b = locals.benutzer!;
	return { laptop: zurueck.origin, name: b.name, rolle: istRolle(b.rolle) ? ROLLEN[b.rolle] : b.rolle };
};

export const actions: Actions = {
	default: async ({ url, locals }) => {
		const zurueck = rueckAdresse(url);
		const state = url.searchParams.get('state') ?? '';
		if (!zurueck || !/^[\w-]{16,64}$/.test(state) || !locals.benutzer) return fail(400, { fehler: 'Ungültige Anfrage.' });
		await protokoll('anmeldung.halle', `Anmeldung am Hallen-Laptop ${zurueck.host} bestätigt: ${locals.benutzer.name}`);
		zurueck.searchParams.set('token', bestaetigungErstellen(locals.benutzer.email, state));
		zurueck.searchParams.set('state', state);
		redirect(303, zurueck.toString(), { external: true });
	}
};
