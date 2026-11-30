// Rollen und Rechte – gemeinsam für Server (Prüfung) und Seiten (Knöpfe ein-/ausblenden).
// Jede Rolle hat alle Rechte der Rolle darunter.

export const ROLLEN = {
	gericht: 'Wettkampfgericht',
	kommissaer: 'Kommissär',
	leitung: 'Turnierleitung',
	admin: 'Administration'
} as const;
export type Rolle = keyof typeof ROLLEN;
export const istRolle = (r: unknown): r is Rolle => typeof r === 'string' && r in ROLLEN;

/** ansehen: Verwaltung lesen · gericht: Uhr, Tore, Strafen · ergebnisse: Ergebnisse nachtragen/korrigieren · planung: Bewerbe, Runden, Gruppen, Zeitplan · verwaltung: Benutzer, Protokoll */
export type Recht = 'ansehen' | 'gericht' | 'ergebnisse' | 'planung' | 'verwaltung';

const RECHTE: Record<Rolle, Recht[]> = {
	gericht: ['ansehen', 'gericht'],
	kommissaer: ['ansehen', 'gericht', 'ergebnisse'],
	leitung: ['ansehen', 'gericht', 'ergebnisse', 'planung'],
	admin: ['ansehen', 'gericht', 'ergebnisse', 'planung', 'verwaltung']
};

export const darf = (rolle: string | null | undefined, recht: Recht) => istRolle(rolle) && RECHTE[rolle].includes(recht);
