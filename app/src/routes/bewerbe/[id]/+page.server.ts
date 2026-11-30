import { error, fail, redirect } from '@sveltejs/kit';
import { asc, eq } from 'drizzle-orm';
import { getDb, schema as t } from '#lib/server/db/index.ts';
import { protokoll } from '#lib/server/turnier.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const db = await getDb();
	const bewerb = await db.query.bewerb.findFirst({
		where: eq(t.bewerb.id, Number(params.id)),
		with: { runden: { orderBy: asc(t.runde.nr), with: { gruppen: true } } }
	});
	if (!bewerb) error(404, 'Bewerb nicht gefunden');
	return { bewerb };
};

export const actions: Actions = {
	runde: async ({ request, params }) => {
		const f = await request.formData();
		const ort = String(f.get('ort') ?? '').trim();
		const datum = String(f.get('datum') ?? '');
		const beginn = String(f.get('beginn') ?? '09:00') || '09:00';
		if (!ort || !/^\d{4}-\d{2}-\d{2}$/.test(datum)) return fail(400, { fehler: 'Bitte Spielort und Datum angeben.' });
		const db = await getDb();
		const bewerbId = Number(params.id);
		const vorhanden = await db.select().from(t.runde).where(eq(t.runde.bewerbId, bewerbId));
		const [r] = await db.insert(t.runde).values({ bewerbId, nr: vorhanden.length + 1, ort, datum, beginn }).returning();
		await protokoll('runde.neu', `Runde angelegt: ${r.nr}. Runde ${ort} ${datum}`, { id: r.id });
		redirect(303, `/runden/${r.id}`);
	},
	loeschen: async ({ request, params }) => {
		const f = await request.formData();
		const id = Number(f.get('id'));
		const db = await getDb();
		const bewerbId = Number(params.id);
		const [r] = await db.select().from(t.runde).where(eq(t.runde.id, id));
		if (!r || r.bewerbId !== bewerbId) return fail(404, { fehler: 'Runde nicht gefunden.' });
		await db.delete(t.runde).where(eq(t.runde.id, id));
		const rest = await db.select().from(t.runde).where(eq(t.runde.bewerbId, bewerbId)).orderBy(asc(t.runde.datum), asc(t.runde.nr));
		for (let i = 0; i < rest.length; i++) await db.update(t.runde).set({ nr: i + 1 }).where(eq(t.runde.id, rest[i].id));
		await protokoll('runde.loeschen', `Runde gelöscht: ${r.nr}. Runde ${r.ort}`, { id });
		return { ok: `${r.ort} gelöscht, Runden neu nummeriert.` };
	}
};
