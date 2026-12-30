import { fail, redirect } from '@sveltejs/kit';
import { asc, desc } from 'drizzle-orm';
import { getDb, schema as t } from '#lib/server/db/index.ts';
import { protokoll } from '#lib/server/turnier.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const db = await getDb();
	const bewerbe = await db.query.bewerb.findMany({
		orderBy: desc(t.bewerb.erstelltAm),
		with: { runden: { orderBy: asc(t.runde.nr) } }
	});
	return { bewerbe };
};

export const actions: Actions = {
	neu: async ({ request }) => {
		const f = await request.formData();
		const name = String(f.get('name') ?? '').trim();
		const veranstalter = String(f.get('veranstalter') ?? '').trim();
		const art = f.get('art') === 'gruempel' ? 'gruempel' : 'radball';
		if (!name) return fail(400, { fehler: 'Bitte einen Namen für den Bewerb angeben.' });
		const db = await getDb();
		const [b] = await db.insert(t.bewerb).values({ name, veranstalter, art }).returning();
		await protokoll('bewerb.neu', `Bewerb angelegt: ${name}`, { id: b.id });
		redirect(303, `/bewerbe/${b.id}`);
	}
};
