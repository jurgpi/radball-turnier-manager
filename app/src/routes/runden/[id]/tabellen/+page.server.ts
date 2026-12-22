import { error } from '@sveltejs/kit';
import { tabelle, type Disqualifikation } from '#lib/domain/tabelle.ts';
import { gesamtWertung } from '#lib/server/gesamt.ts';
import { ladeRunde } from '#lib/server/turnier.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url }) => {
	const runde = await ladeRunde(Number(params.id));
	if (!runde) error(404, 'Runde nicht gefunden');
	// ?gesamt=1: Gesamtwertung über die Runden (solange die Gruppe gleich zusammengesetzt war)
	const gesamt = url.searchParams.get('gesamt') === '1';
	const gw = gesamt ? await gesamtWertung(runde.id, runde) : null;
	const gruppen = runde.gruppen.map((g) => {
		const namen = new Map(g.mannschaften.map((m) => [m.mannschaftId, m.mannschaft.name]));
		const zeilen =
			gw?.[g.id]?.zeilen ??
			tabelle(
				[...namen.keys()],
				g.spiele.map((s) => ({ heim: s.heimId, gast: s.gastId, toreHeim: s.toreHeim, toreGast: s.toreGast, beendet: s.status === 'beendet', gestrichen: s.gestrichen })),
				new Map(g.mannschaften.filter((m) => m.dq).map((m) => [m.mannschaftId, m.dq as Disqualifikation]))
			).map((z) => ({ ...z, name: namen.get(z.mannschaft) ?? '?' }));
		return {
			id: g.id,
			name: g.name,
			gespielt: g.spiele.filter((s) => s.status === 'beendet').length,
			spiele: g.spiele.length,
			zeilen,
			gesamt: gw?.[g.id] ? { abRunde: gw[g.id].abRunde, anzahl: gw[g.id].anzahlRunden, neu: gw[g.id].neu } : null,
			dq: g.mannschaften.filter((m) => m.dq).map((m) => ({ name: m.mannschaft.name, modus: m.dq, grund: m.dqGrund ?? '' }))
		};
	});
	return { runde: { id: runde.id, nr: runde.nr, ort: runde.ort, datum: runde.datum }, gruppen, gesamt };
};
