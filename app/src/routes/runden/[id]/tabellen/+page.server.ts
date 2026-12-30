import { error } from '@sveltejs/kit';
import { ergebnisText, platzVon, sieger } from '#lib/domain/ko.ts';
import { gesamtWertung } from '#lib/server/gesamt.ts';
import { gruppenTabelle, ladeRunde } from '#lib/server/turnier.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url }) => {
	const runde = await ladeRunde(Number(params.id));
	if (!runde) error(404, 'Runde nicht gefunden');
	// ?gesamt=1: Gesamtwertung über die Runden (solange die Gruppe gleich zusammengesetzt war)
	const gruempel = runde.bewerb.art === 'gruempel';
	const gesamt = !gruempel && url.searchParams.get('gesamt') === '1';
	const gw = gesamt ? await gesamtWertung(runde.id, runde) : null;
	const gruppen = runde.gruppen.filter((g) => g.art !== 'ko').map((g) => {
		const namen = new Map(g.mannschaften.map((m) => [m.mannschaftId, m.mannschaft.name]));
		const zeilen =
			gw?.[g.id]?.zeilen ??
			gruppenTabelle(g).map((z) => ({ ...z, name: namen.get(z.mannschaft) ?? '?' }));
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
	// Finalrunden mit Endrang aus Finale und Platzierungsspielen
	const finalrunden = runde.gruppen
		.filter((g) => g.art === 'ko' && g.spiele.length)
		.map((g) => ({
			id: g.id,
			name: g.name,
			raenge: g.spiele
				.flatMap((s) => {
					const p = platzVon(s.bezeichnung);
					const w = s.status === 'beendet' && !s.gestrichen ? sieger(s) : null;
					return p && w ? [{ rang: p, name: s[w].name }, { rang: p + 1, name: s[w === 'heim' ? 'gast' : 'heim'].name }] : [];
				})
				.sort((a, b) => a.rang - b.rang),
			spiele: g.spiele.map((s) => ({
				id: s.id, titel: s.titel, heim: s.heim.name, gast: s.gast.name, start: s.start,
				ergebnis: s.gestrichen ? 'gestrichen' : s.status === 'beendet' ? ergebnisText(s) + (s.nichtAngetreten ? ' w.o.' : '') : s.status === 'laeuft' ? 'läuft' : null
			}))
		}));
	return { gruempel, finalrunden, runde: { id: runde.id, art: runde.bewerb.art, nr: runde.nr, ort: runde.ort, datum: runde.datum }, gruppen, gesamt };
};
