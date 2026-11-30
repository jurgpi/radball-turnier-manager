// Hallen-Buzzer, im Browser erzeugt (wie im Mockup): kurz beim Anpfiff, lang bei Halbzeit/Spielende, doppelt als Pausenhinweis.
// Tonhöhe je Feld. Browser spielen Ton erst nach einer Berührung – daher „Ton aktivieren“.

let ctx: AudioContext | null = null;
const FELD_HZ = [0, 466, 392, 330];

export function tonAktivieren(): boolean {
	try {
		ctx ??= new AudioContext();
		if (ctx.state !== 'running') void ctx.resume();
		return true;
	} catch {
		return false;
	}
}
export const tonBereit = () => !!ctx && ctx.state === 'running';

function buzz(f: number, t: number, lautstaerke: number, dauer: number) {
	if (!ctx) return;
	const out = ctx.createDynamicsCompressor();
	out.connect(ctx.destination);
	const pk = ctx.createBiquadFilter();
	pk.type = 'peaking';
	pk.frequency.value = 3000;
	pk.gain.value = 6;
	pk.connect(out);
	const gn = ctx.createGain();
	gn.gain.setValueAtTime(0.0001, t);
	gn.gain.exponentialRampToValueAtTime(lautstaerke, t + 0.012);
	gn.gain.setValueAtTime(lautstaerke, t + dauer - 0.04);
	gn.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
	gn.connect(pk);
	for (const [typ, r, a] of [['sawtooth', 1, 1], ['sawtooth', 1.018, 0.85], ['square', 1, 0.6], ['square', 2, 0.3]] as const) {
		const o = ctx.createOscillator();
		const g2 = ctx.createGain();
		o.type = typ;
		o.frequency.value = f * r;
		g2.gain.value = a * 0.35;
		o.connect(g2);
		g2.connect(gn);
		o.start(t);
		o.stop(t + dauer + 0.05);
	}
}

export function signalTon(art: 'anpfiff' | 'halbzeit' | 'ende' | 'warnung' | 'hupe', feld = 1, lautstaerke = 0.6) {
	if (!tonBereit() || !ctx) return;
	const f = FELD_HZ[feld] ?? 392;
	const t = ctx.currentTime + 0.03;
	if (art === 'anpfiff') buzz(f, t, lautstaerke, 0.35);
	else if (art === 'warnung') {
		buzz(f * 1.5, t, lautstaerke * 0.6, 0.12);
		buzz(f * 1.5, t + 0.22, lautstaerke * 0.6, 0.12);
	} else buzz(f, t, lautstaerke, 0.8);
}
