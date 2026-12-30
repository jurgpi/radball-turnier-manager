// Finalrunde des Grümpelturniers am Server: K.-o.-Spiele anlegen und mit den Mannschaften füllen, sobald sie feststehen.
import { and, eq } from 'drizzle-orm';
import { istModus, quelleLesen, rangEindeutig, sieger, vorlage, type VQuelle } from '#lib/domain/ko.ts';
import { getDb, schema as t } from './db/index.ts';
import { gruppenTabelle, ladeRunde, protokoll, type RundeDetail } from './turnier.ts';

type Db = Awaited<ReturnType<typeof getDb>>;

/** Gruppen einer Kategorie, in Reihenfolge (ohne Finalrunde). */
export const gruppenDerKategorie = <G extends { art: string; kategorie: string | null }>(gruppen: G[], kategorie: string | null) =>
	gruppen.filter((g) => g.art === 'gruppe' && g.kategorie === kategorie);

/** K.-o.-Spiele aller Finalrunden neu anlegen – nur solange in der Kategorie noch nichts gespielt ist. */
export async function finalrundenErzeugen(r: RundeDetail, db: Db) {
	for (const ko of r.gruppen.filter((g) => g.art === 'ko')) {
		const gruppen = gruppenDerKategorie(r.gruppen, ko.kategorie);
		if ([ko, ...gruppen].some((g) => g.spiele.some((s) => s.status !== 'geplant'))) continue;
		await db.delete(t.spiel).where(eq(t.spiel.gruppeId, ko.id));
		const spiele = istModus(ko.modus) ? vorlage(ko.modus, gruppen.map((g) => g.mannschaften.length)) : null;
		const ids: number[] = [];
		const quelle = (q: VQuelle) => ('g' in q ? `G:${gruppen[q.g].id}:${q.rang}` : 's' in q ? `S:${ids[q.s]}` : `V:${ids[q.v]}`);
		for (const [i, s] of (spiele ?? []).entries()) {
			const [neu] = await db
				.insert(t.spiel)
				.values({ gruppeId: ko.id, nr: i + 1, bezeichnung: s.bezeichnung, heimQuelle: quelle(s.heim), gastQuelle: quelle(s.gast) })
				.returning({ id: t.spiel.id });
			ids.push(neu.id);
		}
	}
}

/** Mannschaft aus einer Quelle; null = steht noch nicht (eindeutig) fest. */
function aufloesen(r: RundeDetail, q: string | null): number | null {
	const x = quelleLesen(q);
	if (!x) return null;
	if (x.art === 'G') {
		const g = r.gruppen.find((y) => y.id === x.gruppe);
		if (!g?.spiele.length || g.spiele.some((s) => s.status !== 'beendet' && !s.gestrichen)) return null;
		return rangEindeutig(gruppenTabelle(g), x.rang);
	}
	const s = r.gruppen.flatMap((g) => g.spiele).find((y) => y.id === x.spiel);
	if (!s || s.status !== 'beendet' || s.gestrichen || !s.bereit) return null;
	const w = sieger(s);
	if (!w) return null;
	return (w === 'heim') === (x.art === 'S') ? s.heimId : s.gastId;
}

/** Alle offenen K.-o.-Spiele einer Runde mit den aktuellen Mannschaften füllen.
 *  Begonnene Spiele bleiben unverändert; passt ihre Besetzung nicht mehr, steht das im Protokoll. */
export async function finalrundenFuellen(rundeId: number, dbIn?: Db) {
	const db = dbIn ?? (await getDb());
	const r = await ladeRunde(rundeId, db);
	if (!r) return;
	for (const g of r.gruppen.filter((x) => x.art === 'ko'))
		for (const s of g.spiele) {
			const neu: { heimId?: number | null; gastId?: number | null } = {};
			for (const seite of ['heim', 'gast'] as const) {
				if (seite === 'heim' ? s.heimFest : s.gastFest) continue;
				const jetzt = seite === 'heim' ? s.heimId : s.gastId;
				const ziel = aufloesen(r, seite === 'heim' ? s.heimQuelle : s.gastQuelle);
				if (ziel === (jetzt > 0 ? jetzt : null)) continue;
				neu[seite === 'heim' ? 'heimId' : 'gastId'] = ziel;
			}
			if (!Object.keys(neu).length || s.gestrichen) continue;
			if (s.status !== 'geplant') {
				const text = `Achtung: ${g.name} ${s.titel} ist schon gespielt oder läuft, nach einer Korrektur wären die Mannschaften aber andere`;
				const [schon] = await db.select({ id: t.ereignis.id }).from(t.ereignis).where(and(eq(t.ereignis.typ, 'ko.konflikt'), eq(t.ereignis.text, text))).limit(1);
				if (!schon) await protokoll('ko.konflikt', text, { spielId: s.id });
				continue;
			}
			await db.update(t.spiel).set(neu).where(and(eq(t.spiel.id, s.id), eq(t.spiel.status, 'geplant')));
		}
}

/** Offene Entscheidungen: Gruppe ist fertig, aber der Rang für ein K.-o.-Spiel ist nicht eindeutig. */
export function offeneEntscheidungen(r: RundeDetail): string[] {
	const aus: string[] = [];
	for (const ko of r.gruppen.filter((g) => g.art === 'ko'))
		for (const s of ko.spiele)
			for (const [id, quelle, name] of [[s.heimId, s.heimQuelle, s.heim.name], [s.gastId, s.gastQuelle, s.gast.name]] as const) {
				const x = quelleLesen(quelle);
				if (id > 0 || x?.art !== 'G') continue;
				const g = r.gruppen.find((y) => y.id === x.gruppe);
				if (g?.spiele.length && g.spiele.every((y) => y.status === 'beendet' || y.gestrichen)) aus.push(`${name} für ${s.titel} (${ko.name})`);
			}
	return aus;
}
