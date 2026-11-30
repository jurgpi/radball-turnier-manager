// Web-App-Manifest der Fan-App: auf den Startbildschirm legen, öffnet direkt diese Runde.
import { error, json } from '@sveltejs/kit';
import { ladeRunde } from '#lib/server/turnier.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
	const r = await ladeRunde(Number(params.id));
	if (!r) error(404, 'Runde nicht gefunden');
	const pfad = `/runden/${r.id}/fan`;
	return json(
		{
			name: `${r.bewerb.name} · ${r.nr}. Runde ${r.ort}`,
			short_name: 'Radball',
			description: 'Spiele, Verspätungen und Ergebnisse live',
			id: pfad,
			start_url: pfad,
			scope: pfad,
			display: 'standalone',
			background_color: '#0c1e44',
			theme_color: '#1f4d9a',
			lang: 'de-AT',
			icons: [
				{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
				{ src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
				{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }
			]
		},
		{ headers: { 'content-type': 'application/manifest+json' } }
	);
};
