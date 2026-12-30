import { error, fail } from '@sveltejs/kit';
import { darf } from '#lib/rollen.ts';
import { dauer, hhmm } from '#lib/domain/zeitplan.ts';
import { ergebnisText } from '#lib/domain/ko.ts';
import { AblaufFehler, planAnpassen, prognose, reihenfolge, verschieben } from '#lib/server/ablauf.ts';
import { ladeRunde, protokoll, zeitplanBerechnen } from '#lib/server/turnier.ts';
import { senden } from '#lib/server/live.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	const r = await ladeRunde(Number(params.id));
	if (!r) error(404, 'Runde nicht gefunden');
	const p = prognose(r);
	const gruppenIndex = new Map(r.gruppen.map((g, i) => [g.id, i]));
	const felder = reihenfolge(r).map((liste, f) => ({
		feld: f + 1,
		spiele: liste.map(({ s, g }) => ({
			id: s.id,
			nr: s.nr,
			titel: s.titel,
			ko: s.ko,
			gruppe: g.name,
			farbe: (gruppenIndex.get(g.id) ?? 0) % 6,
			heim: s.heim.kurz || s.heim.name,
			gast: s.gast.kurz || s.gast.name,
			plan: s.start,
			prognose: Math.round(p.get(s.id)?.start ?? s.start),
			dauer: dauer(g),
			status: s.status,
			ergebnis: s.status === 'beendet' ? s.ko ? ergebnisText(s) : `${s.toreHeim}:${s.toreGast}` : null
		}))
	}));
	const gestrichen = r.gruppen.flatMap((g) => g.spiele.filter((s) => s.gestrichen || s.nichtAngetreten).map((s) => ({ id: s.id, gruppe: g.name, titel: s.titel })));
	return {
		runde: { id: r.id, art: r.bewerb.art, nr: r.nr, ort: r.ort, datum: r.datum, felder: r.felder, beginn: r.beginn, manuell: r.manuellSortiert },
		felder,
		pausen: r.pausen.map((p) => ({ beginn: hhmm(p.beginn), dauer: p.dauer, name: p.bezeichnung })),
		gestrichen,
		darfPlanen: darf(locals.benutzer?.rolle, 'planung')
	};
};

export const actions: Actions = {
	verschieben: async ({ request, params }) => {
		const f = await request.formData();
		const feld = Number(f.get('feld'));
		const ids = String(f.get('ids') ?? '').split(',').filter(Boolean).map(Number);
		try {
			const n = await verschieben(Number(params.id), feld, ids);
			return { ok: n ? `Reihenfolge gespeichert, ${n} ${n === 1 ? 'Spiel hat' : 'Spiele haben'} eine neue Zeit.` : 'Reihenfolge gespeichert.' };
		} catch (e) {
			if (e instanceof AblaufFehler) return fail(409, { fehler: e.message });
			throw e;
		}
	},
	// von Hand angepasste Reihenfolge verwerfen und automatisch neu planen
	neuPlanen: async ({ params }) => {
		const rundeId = Number(params.id);
		await zeitplanBerechnen(rundeId, undefined, 'neu');
		await protokoll('zeitplan.neu', 'Zeitplan automatisch neu geplant (manuelle Reihenfolge verworfen)', { rundeId });
		senden(rundeId, { typ: 'stand' });
		return { ok: 'Zeitplan automatisch neu geplant.' };
	},
	anpassen: async ({ params }) => {
		const n = await planAnpassen(Number(params.id));
		return { ok: n ? `Plan angepasst: ${n} ${n === 1 ? 'Spiel hat' : 'Spiele haben'} eine neue Zeit. Aushänge neu drucken.` : 'Der Plan stimmt bereits mit der Prognose überein.' };
	}
};
