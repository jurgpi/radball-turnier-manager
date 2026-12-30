// Korrekturen durch Wettkampfgericht/Kommissär: Spiel streichen, Nichtantreten, Disqualifikation – jeweils mit Aufheben.
// Alles wird protokolliert; alle offenen Geräte bekommen sofort den neuen Stand.
import { and, eq, or } from 'drizzle-orm';
import type { Disqualifikation } from '#lib/domain/tabelle.ts';
import { getDb, schema as t } from './db/index.ts';
import { rundeVonSpiel, senden } from './live.ts';
import { ergebnisText, sieger } from '#lib/domain/ko.ts';
import { mitSeiten, protokoll } from './turnier.ts';
import { finalrundenFuellen } from './ko.ts';
import { zeitgeberPlanen } from './uhr.ts';
import { jetzt } from './modus.ts';

export class KorrekturFehler extends Error {}

const UHR_AUS = { phase: 'ende', laeuftSeit: null, pauseSeit: null } as const;
const OFFEN = {
	status: 'geplant', phase: 'geplant', toreHeim: 0, toreGast: 0, gelaufenMs: 0, laeuftSeit: null, pauseSeit: null,
	anpfiff: null, abpfiff: null, nichtAngetreten: null, gestrichen: false, wertung: null,
	entscheidung: null, viererHeim: null, viererGast: null
} as const;

async function lade(spielId: number) {
	const db = await getDb();
	const s = await db.query.spiel.findFirst({ where: eq(t.spiel.id, spielId), with: { gruppe: { with: { runde: true } }, heim: true, gast: true } });
	if (!s) throw new KorrekturFehler('Spiel nicht gefunden.');
	return mitSeiten(s);
}
const name = (s: Awaited<ReturnType<typeof lade>>) => `${s.gruppe.name} ${s.titel} ${s.heim.name} – ${s.gast.name}`;

async function fertig(spielId: number) {
	await zeitgeberPlanen(spielId); // räumt Zeitgeber eines gestoppten Spiels weg
	const r = await rundeVonSpiel(spielId);
	if (!r) return;
	await finalrundenFuellen(r); // Grümpelturnier: Mannschaften der nächsten K.-o.-Spiele
	senden(r, { typ: 'stand' });
}
const brauchtMannschaften = (s: { bereit: boolean }) => {
	if (!s.bereit) throw new KorrekturFehler('Die Mannschaften für dieses Spiel stehen noch nicht fest.');
};

/** Spiel streichen (zählt nicht, fällt aus dem Zeitplan); ein laufendes Spiel wird dabei abgebrochen. */
export async function streichen(spielId: number, gestrichen: boolean) {
	const s = await lade(spielId);
	const db = await getDb();
	if (gestrichen) {
		if (s.gestrichen) throw new KorrekturFehler('Das Spiel ist schon gestrichen.');
		const lief = s.status === 'laeuft';
		await db.update(t.spiel).set({ gestrichen: true, ...(lief ? { ...UHR_AUS, status: 'beendet', abpfiff: jetzt() } : {}) }).where(eq(t.spiel.id, s.id));
		await protokoll('korrektur.streichen', `${lief ? 'Abgebrochen und gestrichen' : 'Gestrichen'}: ${name(s)}`, { id: s.id });
	} else {
		if (!s.gestrichen) throw new KorrekturFehler('Das Spiel ist nicht gestrichen.');
		await db.update(t.spiel).set({ gestrichen: false, wertung: null }).where(eq(t.spiel.id, s.id));
		await protokoll('korrektur.wiederherstellen', `Wieder gewertet: ${name(s)}`, { id: s.id });
	}
	await fertig(s.id);
}

/** Eine Mannschaft ist nicht angetreten: Gegner gewinnt mit der Wertung der Runde (z. B. 5 : 0). null = aufheben. */
export async function nichtAngetreten(spielId: number, seite: 'heim' | 'gast' | null) {
	const s = await lade(spielId);
	const db = await getDb();
	if (seite === null) {
		if (!s.nichtAngetreten) throw new KorrekturFehler('Bei diesem Spiel ist kein Nichtantreten eingetragen.');
		await db.update(t.spiel).set(OFFEN).where(eq(t.spiel.id, s.id));
		await protokoll('korrektur.nichtangetreten.aufheben', `Nichtantreten aufgehoben, Spiel wieder offen: ${name(s)}`, { id: s.id });
	} else {
		brauchtMannschaften(s);
		if (s.status !== 'geplant') throw new KorrekturFehler('Nichtantreten geht nur bei einem Spiel, das noch nicht begonnen hat.');
		const w = s.gruppe.runde.toreNichtantreten;
		await db
			.update(t.spiel)
			.set({ ...UHR_AUS, status: 'beendet', nichtAngetreten: seite, toreHeim: seite === 'heim' ? 0 : w, toreGast: seite === 'gast' ? 0 : w })
			.where(eq(t.spiel.id, s.id));
		const wer = seite === 'heim' ? s.heim.name : s.gast.name;
		await protokoll('korrektur.nichtangetreten', `${wer} nicht angetreten, gewertet ${seite === 'heim' ? `0 : ${w}` : `${w} : 0`}: ${name(s)}`, { id: s.id });
	}
	await fertig(s.id);
}

/** Mannschaft in einer Gruppe disqualifizieren. annullieren: alle Spiele zählen nicht (offene werden gestrichen); wo: offene Spiele verloren. */
export async function disqualifizieren(gruppeId: number, mannschaftId: number, modus: Disqualifikation, grund: string) {
	const db = await getDb();
	const gm = await db.query.gruppeMannschaft.findFirst({
		where: and(eq(t.gruppeMannschaft.gruppeId, gruppeId), eq(t.gruppeMannschaft.mannschaftId, mannschaftId)),
		with: { mannschaft: true, gruppe: { with: { runde: true } } }
	});
	if (!gm) throw new KorrekturFehler('Die Mannschaft spielt nicht in dieser Gruppe.');
	if (gm.dq) throw new KorrekturFehler('Die Mannschaft ist schon disqualifiziert.');
	const w = gm.gruppe.runde.toreNichtantreten;
	const spiele = await db.query.spiel.findMany({
		where: and(eq(t.spiel.gruppeId, gruppeId), or(eq(t.spiel.heimId, mannschaftId), eq(t.spiel.gastId, mannschaftId)))
	});
	const offen = spiele.filter((s) => s.status === 'geplant' && !s.gestrichen);
	for (const s of offen) {
		const seite = s.heimId === mannschaftId ? 'heim' : 'gast';
		await db
			.update(t.spiel)
			.set(
				modus === 'annullieren'
					? { gestrichen: true, wertung: 'dq' }
					: { ...UHR_AUS, status: 'beendet', wertung: 'dq', nichtAngetreten: seite, toreHeim: seite === 'heim' ? 0 : w, toreGast: seite === 'gast' ? 0 : w }
			)
			.where(eq(t.spiel.id, s.id));
	}
	await db
		.update(t.gruppeMannschaft)
		.set({ dq: modus, dqGrund: grund })
		.where(and(eq(t.gruppeMannschaft.gruppeId, gruppeId), eq(t.gruppeMannschaft.mannschaftId, mannschaftId)));
	await protokoll(
		'korrektur.dq',
		`${gm.mannschaft.name} in ${gm.gruppe.name} disqualifiziert (${modus === 'annullieren' ? 'alle Spiele annulliert' : `offene Spiele mit 0 : ${w} verloren`}): ${grund}`,
		{ gruppeId, mannschaftId, modus }
	);
	await finalrundenFuellen(gm.gruppe.rundeId);
	senden(gm.gruppe.rundeId, { typ: 'stand' });
	return offen.length;
}

export async function disqualifikationAufheben(gruppeId: number, mannschaftId: number) {
	const db = await getDb();
	const gm = await db.query.gruppeMannschaft.findFirst({
		where: and(eq(t.gruppeMannschaft.gruppeId, gruppeId), eq(t.gruppeMannschaft.mannschaftId, mannschaftId)),
		with: { mannschaft: true, gruppe: true }
	});
	if (!gm?.dq) throw new KorrekturFehler('Diese Mannschaft ist nicht disqualifiziert.');
	// nur die durch die Disqualifikation geänderten Spiele zurücksetzen
	await db
		.update(t.spiel)
		.set(OFFEN)
		.where(and(eq(t.spiel.gruppeId, gruppeId), eq(t.spiel.wertung, 'dq'), or(eq(t.spiel.heimId, mannschaftId), eq(t.spiel.gastId, mannschaftId))));
	await db
		.update(t.gruppeMannschaft)
		.set({ dq: null, dqGrund: null })
		.where(and(eq(t.gruppeMannschaft.gruppeId, gruppeId), eq(t.gruppeMannschaft.mannschaftId, mannschaftId)));
	await protokoll('korrektur.dq.aufheben', `Disqualifikation aufgehoben: ${gm.mannschaft.name} in ${gm.gruppe.name}`, { gruppeId, mannschaftId });
	await finalrundenFuellen(gm.gruppe.rundeId);
	senden(gm.gruppe.rundeId, { typ: 'stand' });
}

/** Ergebnis von Hand eintragen oder korrigieren; eine laufende Uhr wird dabei angehalten. */
export async function ergebnisSetzen(spielId: number, toreHeim: number, toreGast: number, vierer: { heim: number; gast: number } | null = null) {
	const s = await lade(spielId);
	if (s.gestrichen) throw new KorrekturFehler('Das Spiel ist gestrichen – erst wieder werten.');
	brauchtMannschaften(s);
	// K.-o.-Spiel braucht einen Sieger: bei Gleichstand das Ergebnis des 4-Meter-Schießens
	const ko = s.gruppe.art === 'ko';
	const remis = toreHeim === toreGast;
	const neu = { toreHeim, toreGast, viererHeim: ko && remis ? (vierer?.heim ?? null) : null, viererGast: ko && remis ? (vierer?.gast ?? null) : null };
	if (ko && !sieger(neu)) throw new KorrekturFehler('Ein K.-o.-Spiel braucht einen Sieger: Bei Gleichstand bitte auch das 4-Meter-Schießen eintragen.');
	const entscheidung = !ko ? null : remis ? '4m' : s.entscheidung === 'gg' ? 'gg' : null;
	const db = await getDb();
	await db
		.update(t.spiel)
		.set({ ...neu, entscheidung, status: 'beendet', ...UHR_AUS, ...(s.status === 'laeuft' ? { abpfiff: jetzt() } : {}) })
		.where(eq(t.spiel.id, s.id));
	const vorher = s.status === 'beendet' ? ` (vorher ${ergebnisText(s)})` : '';
	await protokoll('spiel.ergebnis', `Ergebnis ${name(s)}: ${ergebnisText({ ...neu, entscheidung })}${vorher}`, { id: s.id });
	await fertig(s.id);
}

/** Ergebnis zurücksetzen (Spiel wieder offen) – inklusive Uhr und Spielprotokoll. */
export async function wiederOeffnen(spielId: number) {
	const s = await lade(spielId);
	const db = await getDb();
	await db.delete(t.spielereignis).where(eq(t.spielereignis.spielId, s.id));
	await db.update(t.spiel).set(OFFEN).where(eq(t.spiel.id, s.id));
	await protokoll('spiel.zuruecksetzen', `Ergebnis zurückgesetzt, Spiel wieder offen: ${name(s)}`, { id: s.id });
	await fertig(s.id);
}

/** K.-o.-Spiel: Mannschaft von Hand festlegen (z. B. nach Losentscheid oder Ausfall). null = wieder automatisch. */
export async function mannschaftFestlegen(spielId: number, seite: 'heim' | 'gast', mannschaftId: number | null) {
	const s = await lade(spielId);
	if (s.gruppe.art !== 'ko') throw new KorrekturFehler('Das geht nur bei Spielen der Finalrunde.');
	if (s.status !== 'geplant') throw new KorrekturFehler('Das Spiel hat schon begonnen.');
	const db = await getDb();
	let wer = 'automatisch';
	if (mannschaftId !== null) {
		const gm = await db.query.gruppeMannschaft.findMany({ where: eq(t.gruppeMannschaft.mannschaftId, mannschaftId), with: { mannschaft: true, gruppe: true } });
		const m = gm.find((x) => x.gruppe.rundeId === s.gruppe.rundeId && x.gruppe.kategorie === s.gruppe.kategorie);
		if (!m) throw new KorrekturFehler('Diese Mannschaft spielt nicht in dieser Kategorie.');
		if ((seite === 'heim' ? s.gastId : s.heimId) === mannschaftId) throw new KorrekturFehler('Diese Mannschaft steht schon auf der anderen Seite.');
		wer = m.mannschaft.name;
	}
	const fest = mannschaftId !== null;
	await db.update(t.spiel).set(seite === 'heim' ? { heimId: mannschaftId, heimFest: fest } : { gastId: mannschaftId, gastFest: fest }).where(eq(t.spiel.id, s.id));
	await protokoll('ko.festlegen', `${s.gruppe.name} ${s.titel}, ${seite === 'heim' ? 'erste' : 'zweite'} Mannschaft: ${wer}`, { id: s.id });
	await fertig(s.id);
}
