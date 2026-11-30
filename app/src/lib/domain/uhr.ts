// Spieluhr ohne Datenbank: aus dem gespeicherten Stand und der aktuellen Zeit die Anzeige berechnen.
// Der Server speichert nur gelaufene Zeit + „läuft seit“; dadurch stimmt die Uhr auch nach Neuladen oder Verbindungsabbruch.

export type Phase = 'geplant' | 'h1' | 'hp' | 'h2' | 'ende';

export type UhrStand = {
	phase: Phase;
	gelaufenMs: number;
	laeuftSeit: number | null;
	pauseSeit: number | null;
	halbzeitMin: number;
	pauseMin: number;
};

export const halbzeitMs = (s: UhrStand) => s.halbzeitMin * 60_000;

/** gelaufene Zeit der aktuellen Halbzeit */
export function gelaufen(s: UhrStand, jetzt: number): number {
	return s.gelaufenMs + (s.laeuftSeit !== null ? Math.max(0, jetzt - s.laeuftSeit) : 0);
}

/** Restzeit der aktuellen Halbzeit (nie negativ) */
export function restzeit(s: UhrStand, jetzt: number): number {
	return Math.max(0, halbzeitMs(s) - gelaufen(s, jetzt));
}

/** Restzeit der Halbzeitpause */
export function pausenRest(s: UhrStand, jetzt: number): number {
	if (s.phase !== 'hp' || s.pauseSeit === null) return 0;
	return Math.max(0, s.pauseMin * 60_000 - (jetzt - s.pauseSeit));
}

/** Zeitpunkt, zu dem die laufende Halbzeit endet (nur wenn die Uhr läuft) */
export function ablaufZeitpunkt(s: UhrStand): number | null {
	if ((s.phase !== 'h1' && s.phase !== 'h2') || s.laeuftSeit === null) return null;
	return s.laeuftSeit + (halbzeitMs(s) - s.gelaufenMs);
}

export function mmss(ms: number): string {
	const sek = Math.ceil(Math.max(0, ms) / 1000);
	return `${String(Math.floor(sek / 60)).padStart(2, '0')}:${String(sek % 60).padStart(2, '0')}`;
}

export type Anzeige = { text: string; art: 'vor' | 'spiel' | 'pause' | 'ende'; laeuft: boolean; restMs: number };

export function anzeige(s: UhrStand, jetzt: number): Anzeige {
	if (s.phase === 'hp') {
		const r = pausenRest(s, jetzt);
		return { text: mmss(r), art: 'pause', laeuft: true, restMs: r };
	}
	if (s.phase === 'ende') return { text: mmss(0), art: 'ende', laeuft: false, restMs: 0 };
	const r = restzeit(s, jetzt);
	return { text: mmss(r), art: s.phase === 'geplant' ? 'vor' : 'spiel', laeuft: s.laeuftSeit !== null && r > 0, restMs: r };
}

export const phaseText: Record<Phase, string> = {
	geplant: 'Vor Spielbeginn',
	h1: '1. Halbzeit',
	hp: 'Halbzeitpause',
	h2: '2. Halbzeit',
	ende: 'Spielende'
};
