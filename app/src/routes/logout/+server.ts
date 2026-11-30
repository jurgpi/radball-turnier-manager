import { redirect } from '@sveltejs/kit';
import { sitzungBeenden } from '#lib/server/auth.ts';
import { protokoll } from '#lib/server/turnier.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ cookies, locals }) => {
	if (locals.benutzer) await protokoll('abmeldung', `Abmeldung: ${locals.benutzer.name}`, null, locals.benutzer);
	await sitzungBeenden(cookies);
	redirect(303, '/login');
};
