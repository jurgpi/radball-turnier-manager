// Alle Turnierdaten für den Hallen-Laptop (nur mit Sync-Schlüssel).
import { json } from '@sveltejs/kit';
import { schluesselOk, syncDaten } from '#lib/server/sync.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request }) => {
	if (!schluesselOk(request.headers.get('authorization'))) return json({ fehler: 'Kein Zugriff.' }, { status: 401 });
	return json(await syncDaten(), { headers: { 'cache-control': 'no-store' } });
};
