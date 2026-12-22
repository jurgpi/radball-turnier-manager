import { error, redirect } from '@sveltejs/kit';
import { googleAktiv, googleUmleitung } from '#lib/server/auth.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url, cookies }) => {
	if (!googleAktiv()) error(404, 'Google-Anmeldung ist nicht eingerichtet.');
	// SvelteKit 3 erlaubt Weiterleitungen nach außen nur auf ausdrücklich freigegebene Adressen
	const einladung = url.searchParams.get('einladung') ?? '';
	if (!/^[\w-]{0,64}$/.test(einladung)) error(400, 'Ungültiger Einladungslink.');
	redirect(303, googleUmleitung(url.origin, url.searchParams.get('ziel') ?? '/', cookies, url.protocol === 'https:', einladung), {
		external: ['https://accounts.google.com']
	});
};
