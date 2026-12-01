import { fail, redirect } from '@sveltejs/kit';
import { dev } from '$app/env';
import { eq } from 'drizzle-orm';
import { googleAktiv, sichererZiel, sitzungAnlegen } from '#lib/server/auth.ts';
import { istHalle, serverUrl } from '#lib/server/modus.ts';
import { getDb, schema as t } from '#lib/server/db/index.ts';
import { protokoll } from '#lib/server/turnier.ts';
import { ROLLEN, istRolle } from '#lib/rollen.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const ziel = sichererZiel(url.searchParams.get('ziel'));
	if (locals.benutzer) redirect(303, ziel);
	return { ziel, google: googleAktiv() && !istHalle(), halle: istHalle() ? serverUrl() : null, test: dev, fehler: url.searchParams.get('fehler'), rollen: ROLLEN };
};

export const actions: Actions = {
	// Nur in der Entwicklung: als Testbenutzer einer Rolle anmelden (ohne Google)
	test: async ({ request, cookies, url }) => {
		if (!dev) return fail(404);
		const f = await request.formData();
		const rolle = String(f.get('rolle'));
		if (!istRolle(rolle)) return fail(400, { fehler: 'Unbekannte Rolle.' });
		const db = await getDb();
		const email = `test-${rolle}@lokal.invalid`;
		let b = await db.query.benutzer.findFirst({ where: eq(t.benutzer.email, email) });
		b ??= (await db.insert(t.benutzer).values({ name: `Test ${ROLLEN[rolle]}`, email, rolle }).returning())[0];
		await sitzungAnlegen(b.id, cookies, url.protocol === 'https:');
		await protokoll('anmeldung', `Test-Anmeldung: ${b.name}`, null, { name: b.name, rolle: b.rolle });
		redirect(303, sichererZiel(String(f.get('ziel') ?? '/')));
	}
};
