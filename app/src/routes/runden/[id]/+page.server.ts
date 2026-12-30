import { error, fail } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { getDb, schema as t } from '#lib/server/db/index.ts';
import { gruppenDerRunde, hinweisNeuGeplant, ladeRunde, protokoll, reihenfolgeNormalisieren, spielplanErzeugen, zeitplanBerechnen } from '#lib/server/turnier.ts';
import { istModus } from '#lib/domain/ko.ts';
import { finalrundenFuellen } from '#lib/server/ko.ts';
import type { Actions, PageServerLoad } from './$types';

const zahl = (f: FormData, k: string, min: number, max: number, def: number) => {
	const v = Number(f.get(k));
	return Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : def;
};
const kurz = (n: string) => n.replace('Dornbirn', 'D´birn').replace('Mosnang', 'Mo');

export const load: PageServerLoad = async ({ params }) => {
	const runde = await ladeRunde(Number(params.id));
	if (!runde) error(404, 'Runde nicht gefunden');
	return { runde };
};

async function gruppeDerRunde(rundeId: number, gruppeId: number) {
	const db = await getDb();
	const [g] = await db.select().from(t.gruppe).where(and(eq(t.gruppe.id, gruppeId), eq(t.gruppe.rundeId, rundeId)));
	return g ?? null;
}

export const actions: Actions = {
	einstellungen: async ({ request, params }) => {
		const f = await request.formData();
		const id = Number(params.id);
		const beginn = String(f.get('beginn') ?? '');
		if (!/^\d{2}:\d{2}$/.test(beginn)) return fail(400, { fehler: 'Bitte einen gültigen Beginn angeben.' });
		const db = await getDb();
		const [vorher] = await db.select({ felder: t.runde.felder }).from(t.runde).where(eq(t.runde.id, id));
		const felder = zahl(f, 'felder', 1, 3, 1);
		await db.update(t.runde).set({ beginn, felder, pauseGruppenwechsel: zahl(f, 'pauseGruppenwechsel', 0, 60, 5) }).where(eq(t.runde.id, id));
		// andere Feldanzahl → neu verteilen; sonst bleibt eine von Hand angepasste Reihenfolge
		const ersetzt = await zeitplanBerechnen(id, undefined, vorher?.felder !== felder ? 'neu' : 'zeiten');
		await protokoll('runde.einstellungen', `Einstellungen der Runde geändert (Beginn ${beginn})`, { id });
		return { ok: `Gespeichert, Zeitplan neu berechnet.${hinweisNeuGeplant(ersetzt)}` };
	},

	pause: async ({ request, params }) => {
		const f = await request.formData();
		const bezeichnung = String(f.get('bezeichnung') ?? '').trim() || 'Pause';
		const beginn = String(f.get('beginn') ?? '');
		if (!/^\d{2}:\d{2}$/.test(beginn)) return fail(400, { fehler: 'Bitte einen Beginn für die Pause angeben.' });
		const db = await getDb();
		await db.insert(t.pausenblock).values({ rundeId: Number(params.id), bezeichnung, beginn, dauer: zahl(f, 'dauer', 5, 180, 30) });
		await zeitplanBerechnen(Number(params.id), undefined, 'zeiten');
		await protokoll('pause.neu', `Feste Pause angelegt: ${bezeichnung} ${beginn}`);
		return { ok: 'Pause angelegt.' };
	},
	pauseLoeschen: async ({ request, params }) => {
		const f = await request.formData();
		const db = await getDb();
		await db.delete(t.pausenblock).where(and(eq(t.pausenblock.id, Number(f.get('id'))), eq(t.pausenblock.rundeId, Number(params.id))));
		await zeitplanBerechnen(Number(params.id), undefined, 'zeiten');
		await protokoll('pause.loeschen', 'Feste Pause entfernt');
		return { ok: 'Pause entfernt.' };
	},

	/** Grümpelturnier: Kategorie mit Gruppen und Finalrunde anlegen; gibt es sie schon, werden fehlende Gruppen ergänzt. */
	kategorie: async ({ request, params }) => {
		const f = await request.formData();
		const rundeId = Number(params.id);
		const kategorie = String(f.get('kategorie') ?? '').trim().slice(0, 20);
		if (!kategorie) return fail(400, { fehler: 'Bitte einen Namen für die Kategorie angeben, z. B. „C“.' });
		const r = await ladeRunde(rundeId);
		if (!r || r.bewerb.art !== 'gruempel') return fail(400, { fehler: 'Kategorien gibt es nur beim Grümpelturnier.' });
		const uhr = String(f.get('fruehestens') ?? '');
		const modus = f.get('modus');
		const anzahl = zahl(f, 'gruppen', 1, 8, 1);
		const da = r.gruppen.filter((g) => g.kategorie?.toLowerCase() === kategorie.toLowerCase());
		if (da.some((g) => g.spiele.some((s) => s.status !== 'geplant'))) return fail(400, { fehler: `Kategorie ${kategorie} hat schon gespielt und kann nicht mehr umgebaut werden.` });
		const gruppen = da.filter((g) => g.art !== 'ko');
		const ko = da.find((g) => g.art === 'ko');
		if (gruppen.length > anzahl) return fail(400, { fehler: `Kategorie ${kategorie} hat schon ${gruppen.length} Gruppen. Überzählige bitte zuerst einzeln löschen.` });
		const werte = {
			halbzeit: zahl(f, 'halbzeit', 1, 30, 5),
			halbzeitpause: 0,
			halbzeiten: 1,
			pauseNachSpiel: zahl(f, 'pauseNachSpiel', 0, 30, 2),
			fruehestens: /^\d{2}:\d{2}$/.test(uhr) ? uhr : null
		};
		const db = await getDb();
		await reihenfolgeNormalisieren(rundeId);
		for (const g of da) await db.update(t.gruppe).set(werte).where(eq(t.gruppe.id, g.id));
		if (gruppen.length === 1 && anzahl > 1 && gruppen[0].name === kategorie) await db.update(t.gruppe).set({ name: `${kategorie}1` }).where(eq(t.gruppe.id, gruppen[0].id));
		let reihenfolge = r.gruppen.length;
		const vergeben = new Set(gruppen.map((g) => g.name));
		for (let n = gruppen.length, nr = 1; n < anzahl; nr++) {
			const name = anzahl === 1 ? kategorie : `${kategorie}${nr}`;
			if (vergeben.has(name) || (nr === 1 && vergeben.has(kategorie))) continue;
			await db.insert(t.gruppe).values({ rundeId, name, kategorie, reihenfolge: reihenfolge++, ...werte });
			n++;
		}
		const koWerte = { ...werte, modus: istModus(modus) ? modus : null, goldenGoal: zahl(f, 'goldenGoal', 0, 15, 3) };
		if (ko) await db.update(t.gruppe).set(koWerte).where(eq(t.gruppe.id, ko.id));
		else if (istModus(modus)) await db.insert(t.gruppe).values({ rundeId, name: `Finalrunde ${kategorie}`, kategorie, art: 'ko', reihenfolge: reihenfolge++, ...koWerte });
		const ersetzt = await spielplanErzeugen(rundeId);
		await protokoll('kategorie', `Kategorie ${kategorie} ${da.length ? 'geändert' : 'angelegt'} (${anzahl} ${anzahl === 1 ? 'Gruppe' : 'Gruppen'})`);
		return { ok: `Kategorie ${kategorie} ${da.length ? 'geändert' : 'angelegt'}.${hinweisNeuGeplant(ersetzt)}` };
	},

	gruppe: async ({ request, params }) => {
		const f = await request.formData();
		const name = String(f.get('name') ?? '').trim();
		if (!name) return fail(400, { fehler: 'Bitte einen Gruppennamen angeben.' });
		const rundeId = Number(params.id);
		const db = await getDb();
		const anzahl = (await gruppenDerRunde(rundeId)).length;
		await db.insert(t.gruppe).values({
			rundeId,
			name,
			reihenfolge: anzahl,
			halbzeit: zahl(f, 'halbzeit', 3, 15, 5),
			halbzeitpause: zahl(f, 'halbzeitpause', 0, 15, 2),
			pauseNachSpiel: zahl(f, 'pauseNachSpiel', 0, 30, 2)
		});
		await protokoll('gruppe.neu', `Gruppe angelegt: ${name}`);
		return { ok: `${name} angelegt.` };
	},

	gruppeAendern: async ({ request, params }) => {
		const f = await request.formData();
		const rundeId = Number(params.id);
		const g = await gruppeDerRunde(rundeId, Number(f.get('id')));
		if (!g) return fail(404, { fehler: 'Gruppe nicht gefunden.' });
		const db = await getDb();
		const feld = String(f.get('feld') ?? 'auto');
		await db
			.update(t.gruppe)
			.set({
				halbzeit: g.halbzeiten === 1 ? zahl(f, 'halbzeit', 1, 30, g.halbzeit) : zahl(f, 'halbzeit', 3, 15, g.halbzeit),
				...(g.kategorie ? { fruehestens: /^\d{2}:\d{2}$/.test(String(f.get('fruehestens') ?? '')) ? String(f.get('fruehestens')) : null } : {}),
				...(g.art === 'ko' ? { goldenGoal: zahl(f, 'goldenGoal', 0, 15, g.goldenGoal), modus: istModus(f.get('modus')) ? String(f.get('modus')) : g.modus } : {}),
				halbzeitpause: zahl(f, 'halbzeitpause', 0, 15, g.halbzeitpause),
				pauseNachSpiel: zahl(f, 'pauseNachSpiel', 0, 30, g.pauseNachSpiel),
				feld: /^[1-3]$/.test(feld) ? feld : 'auto'
			})
			.where(eq(t.gruppe.id, g.id));
		// Im Wechsel mit einer anderen Gruppe (gleicher Zyklus-Schlüssel)
		const partnerId = Number(f.get('wechselMit') || 0);
		const alt = g.zyklus;
		if (alt) {
			await db.update(t.gruppe).set({ zyklus: null }).where(eq(t.gruppe.id, g.id));
			const rest = (await gruppenDerRunde(rundeId)).filter((x) => x.zyklus === alt);
			if (rest.length === 1) await db.update(t.gruppe).set({ zyklus: null }).where(eq(t.gruppe.id, rest[0].id));
		}
		if (partnerId && partnerId !== g.id) {
			const p = await gruppeDerRunde(rundeId, partnerId);
			if (p) {
				const key = p.zyklus || `Z${p.id}`;
				await db.update(t.gruppe).set({ zyklus: key }).where(eq(t.gruppe.id, p.id));
				await db.update(t.gruppe).set({ zyklus: key }).where(eq(t.gruppe.id, g.id));
			}
		}
		// anderes Feld oder anderer Wechsel → neu verteilen; nur Spielzeiten/Pausen → Reihenfolge bleibt
		const nachher = await gruppeDerRunde(rundeId, g.id);
		const umordnen = (nachher?.feld ?? g.feld) !== g.feld || (nachher?.zyklus ?? null) !== (alt ?? null);
		const neuerModus = nachher?.modus !== g.modus;
		if (neuerModus && (await ladeRunde(rundeId))?.gruppen.some((x) => x.kategorie === g.kategorie && x.spiele.some((s) => s.status !== 'geplant'))) {
			await db.update(t.gruppe).set({ modus: g.modus }).where(eq(t.gruppe.id, g.id));
			return fail(400, { fehler: 'In dieser Kategorie wurde schon gespielt, der Finalmodus lässt sich nicht mehr ändern.' });
		}
		const ersetzt = neuerModus ? await spielplanErzeugen(rundeId) : await zeitplanBerechnen(rundeId, undefined, umordnen ? 'neu' : 'zeiten');
		await protokoll('gruppe.aendern', `Gruppe geändert: ${g.name}`);
		return { ok: `${g.name} gespeichert, Zeitplan neu berechnet.${hinweisNeuGeplant(ersetzt)}` };
	},

	verschiebeGruppe: async ({ request, params }) => {
		const f = await request.formData();
		const rundeId = Number(params.id);
		await reihenfolgeNormalisieren(rundeId);
		const gs = await gruppenDerRunde(rundeId);
		const i = gs.findIndex((g) => g.id === Number(f.get('id')));
		const j = i + (f.get('richtung') === 'hoch' ? -1 : 1);
		if (i < 0 || j < 0 || j >= gs.length) return;
		const db = await getDb();
		await db.update(t.gruppe).set({ reihenfolge: j }).where(eq(t.gruppe.id, gs[i].id));
		await db.update(t.gruppe).set({ reihenfolge: i }).where(eq(t.gruppe.id, gs[j].id));
		const ersetzt = await zeitplanBerechnen(rundeId, undefined, 'neu'); // Gruppenreihenfolge = neue Spielreihenfolge
		await protokoll('gruppe.reihenfolge', `Reihenfolge geändert: ${gs[i].name}`);
		if (ersetzt) return { ok: `Reihenfolge der Gruppen geändert.${hinweisNeuGeplant(ersetzt)}` };
	},

	gruppeLoeschen: async ({ request, params }) => {
		const f = await request.formData();
		const rundeId = Number(params.id);
		const g = await gruppeDerRunde(rundeId, Number(f.get('id')));
		if (!g) return fail(404, { fehler: 'Gruppe nicht gefunden.' });
		const db = await getDb();
		const gespielt = await db.select().from(t.spiel).where(and(eq(t.spiel.gruppeId, g.id), eq(t.spiel.status, 'beendet')));
		if (gespielt.length) return fail(400, { fehler: `${g.name} hat schon gespielt und kann nicht gelöscht werden.` });
		await db.delete(t.gruppe).where(eq(t.gruppe.id, g.id));
		await reihenfolgeNormalisieren(rundeId);
		if (g.kategorie && g.art !== 'ko') {
			await spielplanErzeugen(rundeId); // Finalrunde passt nicht mehr zur Gruppenzahl
			await finalrundenFuellen(rundeId);
		} else await zeitplanBerechnen(rundeId, undefined, 'zeiten'); // Lücke schließen, übrige Reihenfolge bleibt
		await protokoll('gruppe.loeschen', `Gruppe gelöscht: ${g.name}`);
		return { ok: `${g.name} gelöscht.` };
	},

	mannschaft: async ({ request, params }) => {
		const f = await request.formData();
		const rundeId = Number(params.id);
		const name = String(f.get('name') ?? '').trim();
		const g = await gruppeDerRunde(rundeId, Number(f.get('gruppeId')));
		if (!g || g.art === 'ko' || !name) return fail(400, { fehler: 'Bitte einen Mannschaftsnamen angeben.' });
		const db = await getDb();
		const [r] = await db.select().from(t.runde).where(eq(t.runde.id, rundeId));
		// gleiche Mannschaft wie in früheren Runden wiederverwenden (Name ohne Groß-/Kleinschreibung) – wichtig für die Gesamtwertung
		const vorhanden = (await db.select().from(t.mannschaft).where(eq(t.mannschaft.bewerbId, r.bewerbId))).find((x) => x.name.trim().toLowerCase() === name.toLowerCase());
		const m = vorhanden ?? (await db.insert(t.mannschaft).values({ bewerbId: r.bewerbId, name, kurz: kurz(name) }).returning())[0];
		const schonDrin = await db.query.gruppeMannschaft.findFirst({ where: and(eq(t.gruppeMannschaft.gruppeId, g.id), eq(t.gruppeMannschaft.mannschaftId, m.id)) });
		if (schonDrin) return fail(400, { fehler: `${m.name} ist schon in ${g.name}.` });
		const inAndererGruppe = (await db.select({ gruppeId: t.gruppeMannschaft.gruppeId }).from(t.gruppeMannschaft).innerJoin(t.gruppe, eq(t.gruppe.id, t.gruppeMannschaft.gruppeId)).where(and(eq(t.gruppe.rundeId, rundeId), eq(t.gruppeMannschaft.mannschaftId, m.id))))[0];
		if (inAndererGruppe) return fail(400, { fehler: `${m.name} spielt in dieser Runde schon in einer anderen Gruppe – zum Wechseln „Verschieben“ verwenden.` });
		await db.insert(t.gruppeMannschaft).values({ gruppeId: g.id, mannschaftId: m.id });
		const ersetzt = await spielplanErzeugen(rundeId);
		await protokoll('mannschaft.neu', `${name} zu ${g.name} hinzugefügt`);
		return { ok: `${name} hinzugefügt, Spielplan neu erzeugt.${hinweisNeuGeplant(ersetzt)}` };
	},

	mannschaftVerschieben: async ({ request, params }) => {
		const f = await request.formData();
		const rundeId = Number(params.id);
		const von = await gruppeDerRunde(rundeId, Number(f.get('von')));
		const nach = await gruppeDerRunde(rundeId, Number(f.get('nach')));
		const mId = Number(f.get('mannschaftId'));
		if (!von || !nach || nach.art === 'ko' || von.id === nach.id) return;
		const db = await getDb();
		await db.update(t.gruppeMannschaft).set({ gruppeId: nach.id }).where(and(eq(t.gruppeMannschaft.gruppeId, von.id), eq(t.gruppeMannschaft.mannschaftId, mId)));
		const ersetzt = await spielplanErzeugen(rundeId);
		const [m] = await db.select().from(t.mannschaft).where(eq(t.mannschaft.id, mId));
		await protokoll('mannschaft.wechsel', `${m?.name} wechselt von ${von.name} zu ${nach.name}`);
		return { ok: `${m?.name} spielt jetzt in ${nach.name}. Spielpläne neu erzeugt.${hinweisNeuGeplant(ersetzt)}` };
	},

	mannschaftEntfernen: async ({ request, params }) => {
		const f = await request.formData();
		const rundeId = Number(params.id);
		const g = await gruppeDerRunde(rundeId, Number(f.get('gruppeId')));
		const mId = Number(f.get('mannschaftId'));
		if (!g) return;
		const db = await getDb();
		const gespielt = await db.select().from(t.spiel).where(and(eq(t.spiel.gruppeId, g.id), eq(t.spiel.status, 'beendet')));
		if (gespielt.length) return fail(400, { fehler: `${g.name} hat schon gespielt. Mannschaften können dann nur noch über das Wettkampfgericht disqualifiziert werden.` });
		await db.delete(t.spiel).where(eq(t.spiel.gruppeId, g.id));
		await db.delete(t.gruppeMannschaft).where(and(eq(t.gruppeMannschaft.gruppeId, g.id), eq(t.gruppeMannschaft.mannschaftId, mId)));
		const ersetzt = await spielplanErzeugen(rundeId);
		await protokoll('mannschaft.entfernen', `Mannschaft aus ${g.name} entfernt`);
		return { ok: `Mannschaft entfernt, Spielplan neu erzeugt.${hinweisNeuGeplant(ersetzt)}` };
	},

	spielplan: async ({ params }) => {
		const ersetzt = await spielplanErzeugen(Number(params.id));
		await protokoll('spielplan.neu', 'Spielplan und Zeitplan neu erzeugt');
		return { ok: `Spielplan und Zeitplan neu erzeugt.${hinweisNeuGeplant(ersetzt)}` };
	}
};
