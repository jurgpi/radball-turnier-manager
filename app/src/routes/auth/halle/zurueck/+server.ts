// Hallen-Laptop: Rückkehr vom Server mit signierter Bestätigung → lokale Sitzung (30 Tage, auch ohne Internet gültig).
import { error, redirect } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { sitzungAnlegen } from '#lib/server/auth.ts';
import { getDb, schema as t } from '#lib/server/db/index.ts';
import { abgleichen } from '#lib/server/halle.ts';
import { istHalle } from '#lib/server/modus.ts';
import { bestaetigungPruefen } from '#lib/server/sync.ts';
import { protokoll } from '#lib/server/turnier.ts';
import type { RequestHandler } from './$types';

const zurLogin = (fehler: string) => redirect(303, `/login?fehler=${encodeURIComponent(fehler)}`);

export const GET: RequestHandler = async ({ url, cookies }) => {
	if (!istHalle()) error(404, 'Nur am Hallen-Laptop.');
	const roh = cookies.get('halle_anmeldung');
	cookies.delete('halle_anmeldung', { path: '/auth/halle' });
	if (!roh) zurLogin('Anmeldung abgelaufen – bitte noch einmal versuchen.');
	const { state, ziel } = JSON.parse(roh!) as { state: string; ziel: string };
	if (url.searchParams.get('state') !== state) zurLogin('Ungültige Anmeldung.');
	const email = bestaetigungPruefen(url.searchParams.get('token') ?? '', state);
	if (!email) zurLogin('Die Bestätigung vom Server ist ungültig oder abgelaufen.');

	await abgleichen(); // Benutzerliste auf aktuellen Stand bringen
	const db = await getDb();
	const b = await db.query.benutzer.findFirst({ where: and(eq(t.benutzer.email, email!), eq(t.benutzer.aktiv, true)) });
	if (!b) zurLogin('Dieses Konto ist am Server nicht (mehr) freigeschaltet.');
	await sitzungAnlegen(b!.id, cookies, url.protocol === 'https:');
	await protokoll('anmeldung', `Anmeldung am Hallen-Laptop: ${b!.name}`, null, { name: b!.name, rolle: b!.rolle });
	redirect(303, ziel);
};
