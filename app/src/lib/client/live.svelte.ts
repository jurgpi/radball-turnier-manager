// Live-Verbindung zum Server (Server-Sent Events). Verbindet sich nach Abbrüchen von selbst neu.
// „jetzt“ ist die Serverzeit (Unterschied zur Geräteuhr wird ausgeglichen) und tickt 4× pro Sekunde.
import type { LiveStand } from '#lib/server/live.ts';

export type Signal = { feld: number; art: 'anpfiff' | 'halbzeit' | 'ende' | 'warnung' | 'hupe'; text: string; bis: number };

export function liveVerbindung(rundeId: number, onSignal?: (s: Signal) => void) {
	const zustand = $state({
		stand: null as LiveStand | null,
		verbunden: false,
		versatz: 0,
		jetzt: Date.now(),
		signale: [] as Signal[]
	});
	let quelle: EventSource | null = null;
	let takt: ReturnType<typeof setInterval> | null = null;

	function start() {
		quelle = new EventSource(`/api/runden/${rundeId}/live`);
		quelle.addEventListener('open', () => (zustand.verbunden = true));
		quelle.addEventListener('error', () => (zustand.verbunden = false));
		quelle.addEventListener('stand', (e) => {
			const s = JSON.parse((e as MessageEvent).data) as LiveStand;
			zustand.versatz = s.serverZeit - Date.now();
			zustand.stand = s;
			zustand.verbunden = true;
		});
		quelle.addEventListener('signal', (e) => {
			const d = JSON.parse((e as MessageEvent).data) as Omit<Signal, 'bis'>;
			const sig: Signal = { ...d, bis: Date.now() + (d.art === 'hupe' ? 1500 : d.art === 'anpfiff' ? 2500 : 6000) };
			zustand.signale = [...zustand.signale.filter((x) => x.bis > Date.now() && x.feld !== sig.feld), sig];
			onSignal?.(sig);
		});
		takt = setInterval(() => {
			zustand.jetzt = Date.now() + zustand.versatz;
			if (zustand.signale.some((x) => x.bis <= Date.now())) zustand.signale = zustand.signale.filter((x) => x.bis > Date.now());
		}, 250);
	}
	function stopp() {
		quelle?.close();
		if (takt) clearInterval(takt);
	}
	return { zustand, start, stopp };
}

/** Aktion an den Server schicken; liefert eine Fehlermeldung oder null. */
export async function sendeAktion(spielId: number, aktion: Record<string, unknown>): Promise<string | null> {
	try {
		const r = await fetch(`/api/spiele/${spielId}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(aktion) });
		if (r.ok) return null;
		const d = await r.json().catch(() => ({}));
		return d.fehler ?? `Fehler ${r.status}`;
	} catch {
		return 'Keine Verbindung zum Server.';
	}
}
