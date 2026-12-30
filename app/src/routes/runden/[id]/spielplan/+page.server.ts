import { error, fail } from '@sveltejs/kit';
import { darf } from '#lib/rollen.ts';
import { dauer } from '#lib/domain/zeitplan.ts';
import { ergebnisText } from '#lib/domain/ko.ts';
import { offeneEntscheidungen } from '#lib/server/ko.ts';
import { ladeRunde } from '#lib/server/turnier.ts';
import {
	disqualifikationAufheben,
	disqualifizieren,
	ergebnisSetzen,
	KorrekturFehler,
	mannschaftFestlegen,
	nichtAngetreten,
	streichen,
	wiederOeffnen
} from '#lib/server/korrektur.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	const runde = await ladeRunde(Number(params.id));
	if (!runde) error(404, 'Runde nicht gefunden');
	const spiele = runde.gruppen
		.flatMap((g, i) => g.spiele.map((s) => ({ ...s, gruppe: g.name, kategorie: g.kategorie, farbe: i % 6, dauer: dauer(g), ergebnis: ergebnisText(s) })))
		.sort((a, b) => a.start - b.start || a.feld - b.feld);
	const gruppen = runde.gruppen.filter((g) => g.art !== 'ko').map((g) => ({
		id: g.id,
		kategorie: g.kategorie,
		name: g.name,
		mannschaften: g.mannschaften.map((m) => ({ id: m.mannschaftId, name: m.mannschaft.name, dq: m.dq, grund: m.dqGrund }))
	}));
	return {
		entscheidungen: offeneEntscheidungen(runde),
		runde: { id: runde.id, art: runde.bewerb.art, nr: runde.nr, ort: runde.ort, datum: runde.datum, felder: runde.felder, bewerbId: runde.bewerbId, toreNichtantreten: runde.toreNichtantreten },
		spiele,
		gruppen,
		darfKorrigieren: darf(locals.benutzer?.rolle, 'ergebnisse')
	};
};

const id = (f: FormData, k = 'id') => Number(f.get(k));

/** Aktion ausführen; erwartete Fehler werden als Meldung angezeigt. */
async function versuche(fn: () => Promise<string>) {
	try {
		return { ok: await fn() };
	} catch (e) {
		if (e instanceof KorrekturFehler) return fail(409, { fehler: e.message });
		throw e;
	}
}

export const actions: Actions = {
	ergebnis: async ({ request }) => {
		const f = await request.formData();
		const th = Number(f.get('toreHeim'));
		const tg = Number(f.get('toreGast'));
		if (![th, tg].every((x) => Number.isInteger(x) && x >= 0 && x <= 50)) return fail(400, { fehler: 'Bitte gültige Torzahlen eingeben.' });
		// K.-o.-Spiel mit Gleichstand: Ergebnis des 4-Meter-Schießens
		const vh = String(f.get('viererHeim') ?? '').trim();
		const vg = String(f.get('viererGast') ?? '').trim();
		const vierer = vh !== '' && vg !== '' ? { heim: Number(vh), gast: Number(vg) } : null;
		if (vierer && ![vierer.heim, vierer.gast].every((x) => Number.isInteger(x) && x >= 0 && x <= 50)) return fail(400, { fehler: 'Bitte ein gültiges Ergebnis im 4-Meter-Schießen eingeben.' });
		return versuche(async () => (await ergebnisSetzen(id(f), th, tg, vierer), `Ergebnis ${th} : ${tg} gespeichert.`));
	},
	zuruecksetzen: async ({ request }) => {
		const f = await request.formData();
		return versuche(async () => (await wiederOeffnen(id(f)), 'Spiel ist wieder offen.'));
	},
	streichen: async ({ request }) => {
		const f = await request.formData();
		return versuche(async () => (await streichen(id(f), true), 'Spiel gestrichen – es zählt nicht für die Tabelle.'));
	},
	wiederherstellen: async ({ request }) => {
		const f = await request.formData();
		return versuche(async () => (await streichen(id(f), false), 'Spiel zählt wieder.'));
	},
	nichtAngetreten: async ({ request }) => {
		const f = await request.formData();
		const seite = String(f.get('seite'));
		if (seite !== 'heim' && seite !== 'gast' && seite !== 'aufheben') return fail(400, { fehler: 'Ungültige Angabe.' });
		return versuche(async () => {
			await nichtAngetreten(id(f), seite === 'aufheben' ? null : seite);
			return seite === 'aufheben' ? 'Nichtantreten aufgehoben, Spiel wieder offen.' : 'Nichtantreten eingetragen.';
		});
	},
	festlegen: async ({ request }) => {
		const f = await request.formData();
		const seite = String(f.get('seite'));
		if (seite !== 'heim' && seite !== 'gast') return fail(400, { fehler: 'Ungültige Angabe.' });
		const m = Number(f.get('mannschaft')) || null;
		return versuche(async () => (await mannschaftFestlegen(id(f), seite, m), m ? 'Mannschaft festgelegt.' : 'Mannschaft wird wieder automatisch gefüllt.'));
	},
	disqualifizieren: async ({ request }) => {
		const f = await request.formData();
		const modus = String(f.get('modus'));
		const grund = String(f.get('grund') ?? '').trim();
		if (modus !== 'annullieren' && modus !== 'wo') return fail(400, { fehler: 'Bitte eine Wertung wählen.' });
		if (!grund) return fail(400, { fehler: 'Bitte einen Grund angeben – er steht im Protokoll und bei der Tabelle.' });
		return versuche(async () => {
			const n = await disqualifizieren(id(f, 'gruppe'), id(f, 'mannschaft'), modus, grund);
			return `Disqualifikation eingetragen${n ? ` (${n} offene ${n === 1 ? 'Spiel' : 'Spiele'} angepasst)` : ''}.`;
		});
	},
	dqAufheben: async ({ request }) => {
		const f = await request.formData();
		return versuche(async () => (await disqualifikationAufheben(id(f, 'gruppe'), id(f, 'mannschaft')), 'Disqualifikation aufgehoben.'));
	}
};
