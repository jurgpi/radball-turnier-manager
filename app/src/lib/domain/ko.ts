// Finalrunde einer Kategorie (Grümpelturnier): Vorlagen für die K.-o.-Spiele und Auswertung der Ergebnisse.
// Woher eine Mannschaft kommt, steht als kurzer Text am Spiel:
// G:<Gruppe>:<Rang> = Rang einer Gruppe, S:<Spiel> = Sieger, V:<Spiel> = Verlierer eines K.-o.-Spiels.
import type { Zeile } from './tabelle.ts';

export const MODI = {
	viertelfinale: 'Viertelfinale, Halbfinale, Finale',
	halbfinale: 'Halbfinale, Finale',
	platzierung: 'Nur Platzierungsspiele'
} as const;
export type Modus = keyof typeof MODI;
export const istModus = (m: unknown): m is Modus => typeof m === 'string' && m in MODI;

/** Quelle in der Vorlage: Gruppe (Index) und Rang, oder Sieger/Verlierer eines früheren Spiels der Vorlage (Index). */
export type VQuelle = { g: number; rang: number } | { s: number } | { v: number };
export type VSpiel = { bezeichnung: string; heim: VQuelle; gast: VQuelle };

const G = (g: number, rang: number): VQuelle => ({ g, rang });
const S = (s: number): VQuelle => ({ s });
const V = (v: number): VQuelle => ({ v });

/** Spiele der Finalrunde; groessen = Mannschaften je Gruppe. null = Vorlage passt nicht zu Gruppenzahl oder Größe. */
export function vorlage(modus: Modus, groessen: number[]): VSpiel[] | null {
	const n = groessen.length;
	const min = n ? Math.min(...groessen) : 0;
	const hf = (a: [VQuelle, VQuelle], b: [VQuelle, VQuelle], ab: number): VSpiel[] => [
		{ bezeichnung: 'Halbfinale 1', heim: a[0], gast: a[1] },
		{ bezeichnung: 'Halbfinale 2', heim: b[0], gast: b[1] },
		{ bezeichnung: 'Spiel um Platz 3', heim: V(ab), gast: V(ab + 1) },
		{ bezeichnung: 'Finale', heim: S(ab), gast: S(ab + 1) }
	];
	if (modus === 'viertelfinale') {
		const paare: [VQuelle, VQuelle][] | null =
			n === 4 && min >= 2
				? [[G(0, 1), G(1, 2)], [G(1, 1), G(0, 2)], [G(2, 1), G(3, 2)], [G(3, 1), G(2, 2)]]
				: n === 2 && min >= 4
					? [[G(0, 1), G(1, 4)], [G(1, 1), G(0, 4)], [G(1, 2), G(0, 3)], [G(0, 2), G(1, 3)]]
					: null;
		if (!paare) return null;
		return [...paare.map(([heim, gast], i) => ({ bezeichnung: `Viertelfinale ${i + 1}`, heim, gast })), ...hf([S(0), S(2)], [S(1), S(3)], 4)];
	}
	if (modus === 'halbfinale') {
		if (n === 1 && min >= 4) return hf([G(0, 1), G(0, 4)], [G(0, 2), G(0, 3)], 0);
		if (n === 2 && min >= 2) return hf([G(0, 1), G(1, 2)], [G(1, 1), G(0, 2)], 0);
		return null;
	}
	const name = (platz: number) => (platz === 1 ? 'Finale' : `Spiel um Platz ${platz}`);
	// eine Gruppe: 1.–2. und 3.–4.; zwei Gruppen: Gleichplatzierte gegeneinander, die letzten zuerst
	if (n === 1 && min >= 2) return [...(min >= 4 ? [{ bezeichnung: name(3), heim: G(0, 3), gast: G(0, 4) }] : []), { bezeichnung: name(1), heim: G(0, 1), gast: G(0, 2) }];
	if (n === 2 && min >= 1) return Array.from({ length: min }, (_, i) => min - i).map((r) => ({ bezeichnung: name(2 * r - 1), heim: G(0, r), gast: G(1, r) }));
	return null;
}

/** Um welchen Platz geht es? Finale = 1; Viertel- und Halbfinale = null. */
export const platzVon = (bezeichnung: string | null) => (bezeichnung === 'Finale' ? 1 : Number(/^Spiel um Platz (\d+)$/.exec(bezeichnung ?? '')?.[1]) || null);

export type Quelle = { art: 'G'; gruppe: number; rang: number } | { art: 'S' | 'V'; spiel: number };
export function quelleLesen(q: string | null): Quelle | null {
	const [art, a, b] = (q ?? '').split(':');
	if (art === 'G' && a && b) return { art, gruppe: Number(a), rang: Number(b) };
	if ((art === 'S' || art === 'V') && a) return { art, spiel: Number(a) };
	return null;
}

const kurz = (bez: string) => bez.replace('Viertelfinale', 'VF').replace('Halbfinale', 'HF');
/** Platzhalter, solange die Mannschaft nicht feststeht: „1. C1“, „Sieger VF 2“. */
export function quelleText(q: string | null, gruppe: (id: number) => string | undefined, spiel: (id: number) => string | undefined): string {
	const x = quelleLesen(q);
	if (!x) return 'offen';
	if (x.art === 'G') return `${x.rang}. ${gruppe(x.gruppe) ?? '?'}`;
	return `${x.art === 'S' ? 'Sieger' : 'Verlierer'} ${kurz(spiel(x.spiel) ?? '?')}`;
}

export type KoErgebnis = { toreHeim: number; toreGast: number; viererHeim: number | null; viererGast: number | null };
/** Wer hat gewonnen? Bei Gleichstand zählt das 4-Meter-Schießen; null = noch nicht entschieden. */
export function sieger(s: KoErgebnis): 'heim' | 'gast' | null {
	const d = s.toreHeim - s.toreGast || (s.viererHeim ?? 0) - (s.viererGast ?? 0);
	return d > 0 ? 'heim' : d < 0 ? 'gast' : null;
}

/** „3 : 2 n. GG“, „1 : 1 (3 : 2 n. 4 m)“ */
export function ergebnisText(s: KoErgebnis & { entscheidung?: string | null }): string {
	const t = `${s.toreHeim} : ${s.toreGast}`;
	if (s.entscheidung === 'gg') return `${t} n. GG`;
	if (s.entscheidung === '4m') return `${t} (${s.viererHeim ?? 0} : ${s.viererGast ?? 0} n. 4 m)`;
	return t;
}

/** Mannschaft auf einem Tabellenrang – null, wenn der Rang nicht eindeutig ist (völliger Gleichstand) oder disqualifiziert. */
export function rangEindeutig(zeilen: Zeile[], rang: number): number | null {
	const z = zeilen[rang - 1];
	if (!z || z.disqualifiziert) return null;
	const gleich = (o?: Zeile) => !!o && !o.disqualifiziert && o.punkte === z.punkte && o.differenz === z.differenz && o.tore === z.tore;
	return gleich(zeilen[rang - 2]) || gleich(zeilen[rang]) ? null : z.mannschaft;
}
