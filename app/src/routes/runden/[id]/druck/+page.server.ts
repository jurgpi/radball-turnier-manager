// Druckvorlagen eines Turniertags (A4): Spielbogen, Aushang, Mannschaftsplan, Ergebnisliste, QR-Aushang.
import { error } from '@sveltejs/kit';
import QRCode from 'qrcode';
import { ergebnisText } from '#lib/domain/ko.ts';
import { gruppenTabelle, ladeRunde } from '#lib/server/turnier.ts';
import { gesamtWertung } from '#lib/server/gesamt.ts';
import type { PageServerLoad } from './$types';

const VORLAGEN = {
	bogen: 'Spielbogen für das Wettkampfgericht',
	aushang: 'Spielplan zum Aushängen (Tische, Fans)',
	team: 'Mannschafts-Spielplan für die Sportler',
	erg: 'Ergebnisliste',
	qr: 'QR-Aushang Live-Ergebnisse',
	plakat: 'Plakat Spielplan (Querformat)',
	gruppen: 'Plakat Gruppen und Spielmodus (Querformat)'
} as const;
/** Plakate gibt es nur beim Grümpelturnier. */
const NUR_GRUEMPEL = ['plakat', 'gruppen'];
type Vorlage = keyof typeof VORLAGEN;

export const load: PageServerLoad = async ({ params, url }) => {
	const r = await ladeRunde(Number(params.id));
	if (!r) error(404, 'Runde nicht gefunden');
	const v = (url.searchParams.get('v') ?? 'bogen') as Vorlage;
	const vorlagen = Object.fromEntries(Object.entries(VORLAGEN).filter(([k]) => r.bewerb.art === 'gruempel' || !NUR_GRUEMPEL.includes(k)));
	const vorlage: Vorlage = v in vorlagen ? v : 'bogen';
	const g = url.searchParams.get('g') ?? 'alle';
	const gefuellt = url.searchParams.get('f') === '1';
	// Ergebnisliste: Gesamtwertung über die Runden dazudrucken
	const zwischenstand = r.bewerb.art !== 'gruempel' && url.searchParams.get('z') === '1';
	const gw = vorlage === 'erg' && zwischenstand ? await gesamtWertung(r.id, r) : null;

	// Live-Ergebnisse: Fan-App der Runde
	const liveUrl = `${url.origin}/runden/${r.id}/fan`;
	const qr = (groesse: 'klein' | 'gross') => QRCode.toString(liveUrl, { type: 'svg', margin: groesse === 'gross' ? 1 : 0, errorCorrectionLevel: 'M' });

	const gruppen = r.gruppen.map((gr, i) => {
		const namen = new Map(gr.mannschaften.map((m) => [m.mannschaftId, { name: m.mannschaft.name, kurz: m.mannschaft.kurz || m.mannschaft.name }]));
		const z = gruppenTabelle(gr);
		return {
			id: gr.id,
			name: gr.name,
			farbe: i % 6,
			ko: gr.art === 'ko',
			kategorie: gr.kategorie,
			modus: gr.modus,
			fruehestens: gr.fruehestens,
			pauseNachSpiel: gr.pauseNachSpiel,
			halbzeit: gr.halbzeit,
			halbzeiten: gr.halbzeiten,
			goldenGoal: gr.goldenGoal,
			pause: gr.halbzeitpause,
			mannschaften: gr.mannschaften.map((m) => ({ id: m.mannschaftId, name: m.mannschaft.name, kurz: m.mannschaft.kurz || m.mannschaft.name })),
			tabelle: z.map((x) => ({ ...x, name: namen.get(x.mannschaft)?.name ?? '?' })),
			gesamt: gw?.[gr.id] && gw[gr.id].anzahlRunden > 1 ? gw[gr.id] : null,
			gesamtNeu: !!gw?.[gr.id]?.neu,
			spiele: gr.spiele.map((s) => ({
				id: s.id,
				nr: s.nr,
				titel: s.titel,
				ergebnis: ergebnisText(s),
				feld: s.feld,
				start: s.start,
				heimId: s.heimId,
				gastId: s.gastId,
				heim: s.heim.name,
				gast: s.gast.name,
				heimKurz: s.heim.kurz || s.heim.name,
				gastKurz: s.gast.kurz || s.gast.name,
				beendet: s.status === 'beendet',
				toreHeim: s.toreHeim,
				toreGast: s.toreGast,
				gestrichen: s.gestrichen,
				nichtAngetreten: s.nichtAngetreten
			}))
		};
	});

	return {
		runde: {
			id: r.id,
			art: r.bewerb.art,
			nr: r.nr,
			ort: r.ort,
			datum: r.datum,
			beginn: r.beginn,
			felder: r.felder,
			bewerb: r.bewerb.name,
			pausen: r.pausen.map((p) => ({ beginn: p.beginn, dauer: p.dauer, name: p.bezeichnung }))
		},
		gruppen,
		auswahl: { vorlage, gruppe: g, gefuellt, zwischenstand },
		vorlagen,
		liveUrl,
		qrKlein: await qr('klein'),
		qrGross: await qr('gross'),
		stand: new Date().toLocaleString('de-AT', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Vienna' })
	};
};
