// Zeitplan des Grümpelturniers: alle Kategorien gemischt, möglichst gleichmäßig verteilt.
// - Eine Kategorie beginnt nicht vor ihrer Uhrzeit; danach sind die Kategorien mit den meisten offenen Spielen zuerst dran.
// - Mannschaften spielen möglichst nie zweimal direkt hintereinander.
// - K.-o.-Spiele kommen erst nach den Spielen, aus denen ihre Mannschaften kommen.
// - Die Finali bilden den Abschluss, in der Reihenfolge der Finalrunden in der Planung.
import { dauer, ueberPausen, type ZGruppe, type ZPause, type ZSpiel } from './zeitplan.ts';

export type KGruppe = ZGruppe & { kategorie: string; fruehestens: number | null };
export type KSpiel = ZSpiel & { nach: number[]; finale: boolean };

export function planeGruempel(e: { beginn: number; felder: number; pausen: ZPause[]; gruppen: KGruppe[]; spiele: KSpiel[] }) {
	const F = Math.max(1, e.felder);
	const gruppe = new Map(e.gruppen.map((g) => [g.id, g]));
	const ids = new Set(e.spiele.map((s) => s.id));
	const feldEnde: (number | null)[] = Array(F).fill(null);
	const teamEnde = new Map<number, number>();
	const ende = new Map<number, number>();
	const aus = new Map<number, { feld: number; start: number }>();
	const eintragen = (s: KSpiel, feld: number, start: number, bis: number) => {
		aus.set(s.id, { feld, start });
		ende.set(s.id, bis);
		if (feld <= F) feldEnde[feld - 1] = Math.max(feldEnde[feld - 1] ?? -Infinity, bis);
		for (const m of [s.heim, s.gast]) teamEnde.set(m, Math.max(teamEnde.get(m) ?? -Infinity, bis));
	};
	for (const s of e.spiele) if (s.fix) eintragen(s, s.fix.feld, s.fix.start, s.fix.ende);

	let finaleStart: number | null = null;
	let offen = e.spiele.filter((s) => !s.fix);
	while (offen.length) {
		const rest = new Map<string, number>();
		for (const s of offen) if (!s.finale) rest.set(gruppe.get(s.gruppeId)!.kategorie, (rest.get(gruppe.get(s.gruppeId)!.kategorie) ?? 0) + 1);
		const bereit = offen.filter((s) => s.nach.every((id) => !ids.has(id) || ende.has(id)) && (!s.finale || !rest.size));
		// Finali erst, wenn alles andere fertig ist (auch auf den anderen Feldern)
		const schluss = Math.max(-Infinity, ...ende.values());
		const finaleAb = finaleStart ?? schluss;
		type K = { s: KSpiel; feld: number; start: number; rang: number[] };
		let best: K | null = null;
		for (const s of bereit.length ? bereit : offen) {
			const g = gruppe.get(s.gruppeId)!;
			const d = dauer(g);
			const zuletzt = Math.max(-Infinity, ...[s.heim, s.gast].map((m) => teamEnde.get(m) ?? -Infinity), ...s.nach.map((id) => ende.get(id) ?? -Infinity));
			for (let f = 0; f < F; f++) {
				if (g.feld !== 'auto' && g.feld <= F && g.feld !== f + 1) continue;
				const feldFrei = feldEnde[f] === null ? e.beginn : feldEnde[f]! + g.pauseNachSpiel;
				const start = ueberPausen(Math.max(e.beginn, feldFrei, g.fruehestens ?? 0, zuletzt + g.pauseNachSpiel, s.finale ? finaleAb + g.pauseNachSpiel : 0), d, e.pausen);
				const direkt = start - zuletzt < d ? 1 : 0;
				const rang = [start, s.finale ? g.reihenfolge : direkt, -(rest.get(g.kategorie) ?? 0), zuletzt, g.reihenfolge, s.nr, f];
				const i = best ? rang.findIndex((x, k) => x !== best!.rang[k]) : 0;
				if (!best || (i >= 0 && rang[i] < best.rang[i])) best = { s, feld: f + 1, start, rang };
			}
		}
		const b = best!;
		if (b.s.finale) finaleStart ??= schluss;
		eintragen(b.s, b.feld, b.start, b.start + dauer(gruppe.get(b.s.gruppeId)!));
		offen = offen.filter((s) => s.id !== b.s.id);
	}
	return aus;
}
