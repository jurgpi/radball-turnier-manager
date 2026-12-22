import { error } from '@sveltejs/kit';
import { ROLLEN, istRolle } from '#lib/rollen.ts';
import { googleAktiv } from '#lib/server/auth.ts';
import { einladungLesen } from '#lib/server/einladung.ts';
import { istHalle } from '#lib/server/modus.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals, setHeaders }) => {
	if (istHalle()) error(404, 'Einladungen bitte am Server öffnen, nicht am Hallen-Laptop.');
	// Der Link ist ein Schlüssel: nicht an andere Seiten weitergeben, nicht zwischenspeichern, nicht in Suchmaschinen
	setHeaders({ 'referrer-policy': 'no-referrer', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' });
	const e = await einladungLesen(params.token);
	return {
		token: params.token,
		google: googleAktiv(),
		angemeldet: locals.benutzer?.name ?? null,
		einladung: e ? { rolle: istRolle(e.rolle) ? ROLLEN[e.rolle] : e.rolle, kennung: e.rolle, ablauf: e.ablauf } : null
	};
};
