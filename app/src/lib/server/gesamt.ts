// Gesamtwertung je Gruppe über die Runden eines Bewerbs (siehe #lib/domain/gesamt.ts für die Regel).
import { and, asc, eq, lte } from 'drizzle-orm';
import { wertungsKette, type GRunde } from '#lib/domain/gesamt.ts';
import { tabelle, type Disqualifikation, type Zeile } from '#lib/domain/tabelle.ts';
import { getDb, schema as t } from './db/index.ts';
import { ladeRunde, type RundeDetail } from './turnier.ts';

export type GesamtGruppe = {
	gruppeId: number;
	/** ab welcher Runde gezählt wird (Nummer) */
	abRunde: number;
	/** wie viele Runden zählen */
	anzahlRunden: number;
	/** Gruppe wurde in dieser Runde neu zusammengesetzt – Wertung beginnt neu */
	neu: boolean;
	zeilen: (Zeile & { name: string })[];
};

/** Gesamtwertung aller Gruppen einer Runde. Schlüssel: Gruppen-Id der aktuellen Runde. */
export async function gesamtWertung(rundeId: number, aktuellIn?: RundeDetail): Promise<Record<number, GesamtGruppe>> {
	const aktuell = aktuellIn ?? (await ladeRunde(rundeId));
	if (!aktuell) return {};
	const db = await getDb();
	const nummern = await db
		.select({ id: t.runde.id, nr: t.runde.nr })
		.from(t.runde)
		.where(and(eq(t.runde.bewerbId, aktuell.bewerbId), lte(t.runde.nr, aktuell.nr)))
		.orderBy(asc(t.runde.nr));
	const details = (await Promise.all(nummern.map((r) => (r.id === aktuell.id ? aktuell : ladeRunde(r.id))))).filter((r): r is RundeDetail => !!r);
	const runden: GRunde[] = details.map((r) => ({ nr: r.nr, gruppen: r.gruppen.map((g) => ({ id: g.id, name: g.name, mannschaften: g.mannschaften.map((m) => m.mannschaftId) })) }));
	const gruppen = new Map(details.flatMap((r) => r.gruppen.map((g) => [g.id, g] as const)));

	const aus: Record<number, GesamtGruppe> = {};
	for (const g of aktuell.gruppen) {
		const k = wertungsKette({ id: g.id, name: g.name, mannschaften: g.mannschaften.map((m) => m.mannschaftId) }, aktuell.nr, runden);
		const spiele = k.gruppenIds.flatMap((id) => gruppen.get(id)?.spiele ?? []);
		const namen = new Map(g.mannschaften.map((m) => [m.mannschaftId, m.mannschaft.name]));
		const dq = new Map(g.mannschaften.filter((m) => m.dq).map((m) => [m.mannschaftId, m.dq as Disqualifikation]));
		const z = tabelle(
			[...namen.keys()],
			spiele.map((s) => ({ heim: s.heimId, gast: s.gastId, toreHeim: s.toreHeim, toreGast: s.toreGast, beendet: s.status === 'beendet', gestrichen: s.gestrichen })),
			dq
		);
		aus[g.id] = { gruppeId: g.id, abRunde: k.abRunde, anzahlRunden: k.gruppenIds.length, neu: k.neu, zeilen: z.map((x) => ({ ...x, name: namen.get(x.mannschaft) ?? '?' })) };
	}
	return aus;
}
