// In der Halle (ohne Internet) geänderte Spiele und Protokolleinträge übernehmen (nur mit Sync-Schlüssel).
import { json } from '@sveltejs/kit';
import { hochUebernehmen, schluesselOk, type HochDaten } from '#lib/server/sync.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	if (!schluesselOk(request.headers.get('authorization'))) return json({ fehler: 'Kein Zugriff.' }, { status: 401 });
	const d = (await request.json().catch(() => null)) as HochDaten | null;
	if (!d || !Array.isArray(d.spiele) || !Array.isArray(d.protokoll)) return json({ fehler: 'Ungültige Daten.' }, { status: 400 });
	return json(await hochUebernehmen(d));
};
