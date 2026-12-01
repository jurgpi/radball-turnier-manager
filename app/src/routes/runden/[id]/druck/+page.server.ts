// Druckvorlagen eines Turniertags (A4): Spielbogen, Aushang, Mannschaftsplan, Ergebnisliste, QR-Aushang.
import { error } from '@sveltejs/kit';
import QRCode from 'qrcode';
import { tabelle, type Disqualifikation } from '#lib/domain/tabelle.ts';
import { ladeRunde } from '#lib/server/turnier.ts';
import { gesamtWertung } from '#lib/server/gesamt.ts';
import type { PageServerLoad } from './$types';

const VORLAGEN = {
	bogen: 'Spielbogen für das Wettkampfgericht',
	aushang: 'Spielplan zum Aushängen (Tische, Fans)',
	team: 'Mannschafts-Spielplan für die Sportler',
	erg: 'Ergebnisliste',
	qr: 'QR-Aushang Live-Ergebnisse'
} as const;
type Vorlage = keyof typeof VORLAGEN;

export const load: PageServerLoad = async ({ params, url }) => {
	const r = await ladeRunde(Number(params.id));
	if (!r) error(404, 'Runde nicht gefunden');
	const v = (url.searchParams.get('v') ?? 'bogen') as Vorlage;
	const vorlage: Vorlage = v in VORLAGEN ? v : 'bogen';
	const g = url.searchParams.get('g') ?? 'alle';
	const gefuellt = url.searchParams.get('f') === '1';
	// Ergebnisliste: Gesamtwertung über die Runden dazudrucken
	const zwischenstand = url.searchParams.get('z') === '1';
	const gw = vorlage === 'erg' && zwischenstand ? await gesamtWertung(r.id, r) : null;

	// Live-Ergebnisse: Fan-App der Runde
	const liveUrl = `${url.origin}/runden/${r.id}/fan`;
	const qr = (groesse: 'klein' | 'gross') => QRCode.toString(liveUrl, { type: 'svg', margin: groesse === 'gross' ? 1 : 0, errorCorrectionLevel: 'M' });

	const gruppen = r.gruppen.map((gr, i) => {
		const namen = new Map(gr.mannschaften.map((m) => [m.mannschaftId, { name: m.mannschaft.name, kurz: m.mannschaft.kurz || m.mannschaft.name }]));
		const dq = new Map(gr.mannschaften.filter((m) => m.dq).map((m) => [m.mannschaftId, m.dq as Disqualifikation]));
		const z = tabelle(
			[...namen.keys()],
			gr.spiele.map((s) => ({ heim: s.heimId, gast: s.gastId, toreHeim: s.toreHeim, toreGast: s.toreGast, beendet: s.status === 'beendet', gestrichen: s.gestrichen })),
			dq
		);
		return {
			id: gr.id,
			name: gr.name,
			farbe: i % 6,
			halbzeit: gr.halbzeit,
			pause: gr.halbzeitpause,
			mannschaften: gr.mannschaften.map((m) => ({ id: m.mannschaftId, name: m.mannschaft.name, kurz: m.mannschaft.kurz || m.mannschaft.name })),
			tabelle: z.map((x) => ({ ...x, name: namen.get(x.mannschaft)?.name ?? '?' })),
			gesamt: gw?.[gr.id] && gw[gr.id].anzahlRunden > 1 ? gw[gr.id] : null,
			gesamtNeu: !!gw?.[gr.id]?.neu,
			spiele: gr.spiele.map((s) => ({
				id: s.id,
				nr: s.nr,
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
		vorlagen: VORLAGEN,
		liveUrl,
		qrKlein: await qr('klein'),
		qrGross: await qr('gross'),
		stand: new Date().toLocaleString('de-AT', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Vienna' })
	};
};
