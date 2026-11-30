import { error, fail } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { getDb, schema as t } from '#lib/server/db/index.ts';
import { ladeRunde, protokoll } from '#lib/server/turnier.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const runde = await ladeRunde(Number(params.id));
	if (!runde) error(404, 'Runde nicht gefunden');
	const spiele = runde.gruppen
		.flatMap((g) => g.spiele.map((s) => ({ ...s, gruppe: g.name, dauer: 2 * g.halbzeit + g.halbzeitpause })))
		.sort((a, b) => a.start - b.start || a.feld - b.feld);
	return { runde: { id: runde.id, nr: runde.nr, ort: runde.ort, felder: runde.felder, bewerbId: runde.bewerbId, pausen: runde.pausen }, spiele };
};

async function spielDerRunde(rundeId: number, spielId: number) {
	const r = await ladeRunde(rundeId);
	return r?.gruppen.flatMap((g) => g.spiele.map((s) => ({ ...s, gruppe: g.name }))).find((s) => s.id === spielId) ?? null;
}

export const actions: Actions = {
	ergebnis: async ({ request, params }) => {
		const f = await request.formData();
		const s = await spielDerRunde(Number(params.id), Number(f.get('id')));
		if (!s) return fail(404, { fehler: 'Spiel nicht gefunden.' });
		const th = Number(f.get('toreHeim'));
		const tg = Number(f.get('toreGast'));
		if (![th, tg].every((x) => Number.isInteger(x) && x >= 0 && x <= 50)) return fail(400, { fehler: 'Bitte gültige Torzahlen eingeben.' });
		const db = await getDb();
		await db.update(t.spiel).set({ toreHeim: th, toreGast: tg, status: 'beendet' }).where(eq(t.spiel.id, s.id));
		await protokoll('spiel.ergebnis', `Ergebnis ${s.gruppe} Spiel ${s.nr} ${s.heim.name} – ${s.gast.name}: ${th} : ${tg}`, { id: s.id });
		return { ok: `Spiel ${s.nr} (${s.gruppe}): ${th} : ${tg} gespeichert.` };
	},
	zuruecksetzen: async ({ request, params }) => {
		const f = await request.formData();
		const s = await spielDerRunde(Number(params.id), Number(f.get('id')));
		if (!s) return fail(404, { fehler: 'Spiel nicht gefunden.' });
		const db = await getDb();
		await db.update(t.spiel).set({ toreHeim: 0, toreGast: 0, status: 'geplant' }).where(eq(t.spiel.id, s.id));
		await protokoll('spiel.zuruecksetzen', `Ergebnis zurückgesetzt: ${s.gruppe} Spiel ${s.nr}`, { id: s.id });
		return { ok: `Spiel ${s.nr} (${s.gruppe}) wieder offen.` };
	}
};
