// Ablauf eines Turniertags auf dem Server: Prognose aus den Live-Daten, Spiele verschieben, Plan an die Verspätung anpassen.
import { eq } from 'drizzle-orm';
import { ablaufBerechnen, tagesMinuten, type ASpiel } from '#lib/domain/ablauf.ts';
import { pausenRest, restzeit, type Phase, type UhrStand } from '#lib/domain/uhr.ts';
import { dauer, hhmm } from '#lib/domain/zeitplan.ts';
import { getDb, schema as t } from './db/index.ts';
import { senden } from './live.ts';
import { ladeRunde, protokoll, type RundeDetail } from './turnier.ts';

type RSpiel = RundeDetail['gruppen'][number]['spiele'][number];
type RGruppe = RundeDetail['gruppen'][number];

const zaehlt = (s: RSpiel) => !s.gestrichen && !s.nichtAngetreten;
const gespielt = (s: RSpiel) => s.status !== 'geplant';

/** Tatsächlicher Anfang und (erwartetes) Ende eines gespielten oder laufenden Spiels in Minuten. */
function istZeiten(s: RSpiel, g: RGruppe, jetzt: number, beginn: number) {
	const minutenWien = (ms: number) => tagesMinuten(ms, beginn);
	const d = dauer(g);
	const start = s.anpfiff ? minutenWien(s.anpfiff) : s.start;
	if (s.status === 'beendet' || s.phase === 'ende') return { start, ende: s.abpfiff ? minutenWien(s.abpfiff) : start + d };
	const u: UhrStand = { phase: s.phase as Phase, gelaufenMs: s.gelaufenMs, laeuftSeit: s.laeuftSeit, pauseSeit: s.pauseSeit, halbzeitMin: g.halbzeit, pauseMin: g.halbzeitpause, ggMin: g.goldenGoal };
	const hz = g.halbzeit * 60_000;
	const rest = u.phase === '4m' ? 2 * 60_000 : u.phase === 'gg' || (u.phase === 'h1' && g.halbzeiten === 1) ? restzeit(u, jetzt) : u.phase === 'h1' ? restzeit(u, jetzt) + g.halbzeitpause * 60_000 + hz : u.phase === 'hp' ? pausenRest(u, jetzt) + hz : u.phase === 'h2' ? restzeit(u, jetzt) : d * 60_000;
	return { start, ende: minutenWien(jetzt) + rest / 60_000 };
}

/** Spiele je Feld in Spielreihenfolge: gespielte nach tatsächlichem Anpfiff, dann offene nach Plan. */
export function reihenfolge(r: RundeDetail) {
	const alle = r.gruppen.flatMap((g) => g.spiele.filter(zaehlt).map((s) => ({ s, g })));
	const schluessel = (x: { s: RSpiel }) => [gespielt(x.s) ? 0 : 1, gespielt(x.s) ? (x.s.anpfiff ?? x.s.start * 60_000) : x.s.start, x.s.id];
	return Array.from({ length: Math.max(1, r.felder) }, (_, f) =>
		alle
			.filter((x) => x.s.feld === f + 1)
			.sort((a, b) => {
				const [a1, a2, a3] = schluessel(a);
				const [b1, b2, b3] = schluessel(b);
				return a1 - b1 || a2 - b2 || a3 - b3;
			})
	);
}

function eingabe(r: RundeDetail, felder: ReturnType<typeof reihenfolge>, ist: (s: RSpiel, g: RGruppe) => ASpiel['ist'], nichtVorPlan: boolean) {
	return {
		beginn: hhmm(r.beginn),
		pauseGruppenwechsel: r.bewerb.art === 'gruempel' ? 0 : r.pauseGruppenwechsel,
		pausen: r.pausen.map((p) => ({ beginn: hhmm(p.beginn), dauer: p.dauer })),
		gruppen: r.gruppen.map((g) => ({ id: g.id, halbzeit: g.halbzeit, halbzeitpause: g.halbzeitpause, halbzeiten: g.halbzeiten, pauseNachSpiel: g.pauseNachSpiel, zyklus: g.zyklus, fruehestens: g.fruehestens ? hhmm(g.fruehestens) : null })),
		felder: felder.map((l) => l.map(({ s, g }) => ({ id: s.id, gruppeId: g.id, heim: s.heimId, gast: s.gastId, nach: s.nach, plan: s.start, ist: ist(s, g) }))),
		nichtVorPlan
	};
}

/** Prognose: wann beginnen die Spiele voraussichtlich, gemessen an Anpfiff, Abpfiff und laufender Uhr? */
export function prognose(r: RundeDetail, jetzt = Date.now()) {
	return ablaufBerechnen(eingabe(r, reihenfolge(r), (s, g) => (gespielt(s) ? istZeiten(s, g, jetzt, hhmm(r.beginn)) : undefined), true));
}

export class AblaufFehler extends Error {}

/** Neue Reihenfolge der offenen Spiele eines Feldes übernehmen und die Planzeiten neu berechnen. */
export async function verschieben(rundeId: number, feld: number, ids: number[]) {
	const r = await ladeRunde(rundeId);
	if (!r) throw new AblaufFehler('Runde nicht gefunden.');
	const felder = reihenfolge(r);
	const liste = felder[feld - 1];
	if (!liste) throw new AblaufFehler('Unbekanntes Feld.');
	const offen = liste.filter((x) => !gespielt(x.s));
	const neu = ids.map((id) => offen.find((x) => x.s.id === id));
	if (neu.length !== offen.length || neu.some((x) => !x) || new Set(ids).size !== ids.length)
		throw new AblaufFehler('Der Zeitplan hat sich inzwischen geändert – bitte neu laden.');
	// K.-o.-Spiele nicht vor die Spiele legen, aus denen ihre Mannschaften kommen
	neu.forEach((x, i) => {
		if (neu.slice(i + 1).some((y) => x!.s.nach.includes(y!.s.id)))
			throw new AblaufFehler(`${x!.g.name} ${x!.s.titel} geht dort nicht: Davor müssen die Spiele liegen, aus denen die Mannschaften kommen.`);
	});
	felder[feld - 1] = [...liste.filter((x) => gespielt(x.s)), ...(neu as typeof offen)];

	const n = await speichern(r, planNachReihenfolge(r, felder));
	// ab jetzt bei Änderungen an Zeiten und Pausen die Reihenfolge behalten
	await (await getDb()).update(t.runde).set({ manuellSortiert: true }).where(eq(t.runde.id, rundeId));
	await protokoll('zeitplan.verschieben', `Zeitplan${r.felder > 1 ? ` Feld ${feld}` : ''} umgestellt (${n} Spiele mit neuer Zeit)`, { rundeId, feld, ids });
	senden(rundeId, { typ: 'stand' });
	return n;
}

/** Planzeiten für eine feste Reihenfolge je Feld: gespielte Spiele zählen mit ihrer Planzeit (Verspätungen zeigt die Prognose). */
function planNachReihenfolge(r: RundeDetail, felder: ReturnType<typeof reihenfolge>) {
	return ablaufBerechnen(eingabe(r, felder, (s, g) => (gespielt(s) ? { start: s.start, ende: s.start + dauer(g) } : undefined), false));
}

/** Nur die Zeiten neu rechnen, Reihenfolge und Felder bleiben (nach Änderungen an Beginn, Pausen, Spielzeit …). */
export async function zeitenBehalten(r: RundeDetail) {
	return speichern(r, planNachReihenfolge(r, reihenfolge(r)));
}

/** Planzeiten der offenen Spiele auf die aktuelle Prognose setzen (z. B. für neue Aushänge). */
export async function planAnpassen(rundeId: number) {
	const r = await ladeRunde(rundeId);
	if (!r) throw new AblaufFehler('Runde nicht gefunden.');
	const p = prognose(r);
	const n = await speichern(r, p);
	await protokoll('zeitplan.anpassen', `Zeitplan an die Verspätung angepasst (${n} Spiele mit neuer Zeit)`, { rundeId });
	senden(rundeId, { typ: 'stand' });
	return n;
}

async function speichern(r: RundeDetail, zeiten: Map<number, { start: number }>) {
	const db = await getDb();
	let n = 0;
	for (const g of r.gruppen)
		for (const s of g.spiele) {
			const z = zeiten.get(s.id);
			if (!z || gespielt(s)) continue;
			const start = Math.ceil(z.start - 0.01);
			if (start === s.start) continue;
			await db.update(t.spiel).set({ start }).where(eq(t.spiel.id, s.id));
			n++;
		}
	return n;
}

