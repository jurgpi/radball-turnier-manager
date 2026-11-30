// Live-Strom einer Runde (Server-Sent Events): erst der komplette Stand, danach bei jeder Änderung neu, dazu Signale.
import { error } from '@sveltejs/kit';
import { abonnieren, liveStand, type LiveNachricht } from '#lib/server/live.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, request }) => {
	const rundeId = Number(params.id);
	const erst = await liveStand(rundeId);
	if (!erst) error(404, 'Runde nicht gefunden');
	const enc = new TextEncoder();
	let aus: (() => void) | null = null;
	let herz: ReturnType<typeof setInterval> | null = null;

	const stream = new ReadableStream({
		start(c) {
			const schick = (ereignis: string, daten: unknown) => {
				try {
					c.enqueue(enc.encode(`event: ${ereignis}\ndata: ${JSON.stringify(daten)}\n\n`));
				} catch {
					/* Verbindung schon zu */
				}
			};
			schick('stand', erst);
			let laeuft = false;
			let nochmal = false;
			const neuSenden = async () => {
				if (laeuft) return void (nochmal = true);
				laeuft = true;
				try {
					const s = await liveStand(rundeId);
					if (s) schick('stand', s);
				} finally {
					laeuft = false;
					if (nochmal) {
						nochmal = false;
						void neuSenden();
					}
				}
			};
			aus = abonnieren(rundeId, (n: LiveNachricht) => {
				if (n.typ === 'stand') void neuSenden();
				else schick('signal', n);
			});
			let takt = 0;
			herz = setInterval(() => {
				// jede Minute den ganzen Stand (Prognose wandert, solange eine Uhr steht), sonst nur ein Lebenszeichen
				if (++takt % 4 === 0) return void neuSenden();
				try {
					c.enqueue(enc.encode(`: ok ${Date.now()}\n\n`));
				} catch {
					/* zu */
				}
			}, 15_000);
			request.signal.addEventListener('abort', () => {
				aus?.();
				if (herz) clearInterval(herz);
				try {
					c.close();
				} catch {
					/* schon zu */
				}
			});
		},
		cancel() {
			aus?.();
			if (herz) clearInterval(herz);
		}
	});

	return new Response(stream, {
		headers: {
			'content-type': 'text/event-stream; charset=utf-8',
			'cache-control': 'no-cache, no-transform',
			connection: 'keep-alive',
			'x-accel-buffering': 'no'
		}
	});
};
