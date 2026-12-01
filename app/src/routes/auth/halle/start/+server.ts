// Hallen-Laptop: Anmeldung über den Server beginnen.
import { error, redirect } from '@sveltejs/kit';
import { randomBytes } from 'node:crypto';
import { sichererZiel } from '#lib/server/auth.ts';
import { istHalle, serverUrl } from '#lib/server/modus.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url, cookies }) => {
	if (!istHalle() || !serverUrl()) error(404, 'Nur am Hallen-Laptop.');
	const state = randomBytes(18).toString('base64url');
	cookies.set('halle_anmeldung', JSON.stringify({ state, ziel: sichererZiel(url.searchParams.get('ziel')) }), {
		path: '/auth/halle',
		httpOnly: true,
		sameSite: 'lax',
		secure: url.protocol === 'https:',
		maxAge: 600
	});
	const ziel = new URL(`${serverUrl()}/auth/halle`);
	ziel.searchParams.set('zurueck', `${url.origin}/auth/halle/zurueck`);
	ziel.searchParams.set('state', state);
	redirect(303, ziel.toString(), { external: [serverUrl()] });
};
