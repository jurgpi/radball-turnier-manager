import { error, redirect } from '@sveltejs/kit';
import { googleAktiv, googleUmleitung } from '#lib/server/auth.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url, cookies }) => {
	if (!googleAktiv()) error(404, 'Google-Anmeldung ist nicht eingerichtet.');
	redirect(303, googleUmleitung(url.origin, url.searchParams.get('ziel') ?? '/', cookies, url.protocol === 'https:'));
};
