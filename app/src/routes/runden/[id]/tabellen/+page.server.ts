import { error } from '@sveltejs/kit';
import { tabelle, type Disqualifikation } from '#lib/domain/tabelle.ts';
import { ladeRunde } from '#lib/server/turnier.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const runde = await ladeRunde(Number(params.id));
	if (!runde) error(404, 'Runde nicht gefunden');
	const gruppen = runde.gruppen.map((g) => {
		const namen = new Map(g.mannschaften.map((m) => [m.mannschaftId, m.mannschaft.name]));
		const zeilen = tabelle(
			[...namen.keys()],
			g.spiele.map((s) => ({ heim: s.heimId, gast: s.gastId, toreHeim: s.toreHeim, toreGast: s.toreGast, beendet: s.status === 'beendet', gestrichen: s.gestrichen })),
			new Map(g.mannschaften.filter((m) => m.dq).map((m) => [m.mannschaftId, m.dq as Disqualifikation]))
		);
		return {
			id: g.id,
			name: g.name,
			gespielt: g.spiele.filter((s) => s.status === 'beendet').length,
			spiele: g.spiele.length,
			zeilen: zeilen.map((z) => ({ ...z, name: namen.get(z.mannschaft) ?? '?' })),
			dq: g.mannschaften.filter((m) => m.dq).map((m) => ({ name: m.mannschaft.name, modus: m.dq, grund: m.dqGrund ?? '' }))
		};
	});
	return { runde: { id: runde.id, nr: runde.nr, ort: runde.ort }, gruppen };
};
