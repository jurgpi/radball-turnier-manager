// Service Worker nur für die Fan-App (Scope /runden/): Seite und Programmdateien für den Fall ohne Netz zwischenspeichern.
// Immer zuerst das Netz – nur wenn das nicht geht, der letzte gespeicherte Stand. Die Live-Daten selbst (Server-Sent Events)
// gehen nie über den Cache; den letzten Spielstand hält die Seite im Browser-Speicher.
const CACHE = 'radball-fan-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
	e.waitUntil(
		(async () => {
			for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
			await self.clients.claim();
		})()
	);
});

self.addEventListener('fetch', (e) => {
	const req = e.request;
	if (req.method !== 'GET') return;
	const url = new URL(req.url);
	if (url.origin !== self.location.origin) return;
	if (req.headers.get('accept')?.includes('text/event-stream') || url.pathname.startsWith('/api/')) return;
	const fanSeite = /^\/runden\/\d+\/fan(\/|$)/.test(url.pathname) || url.pathname.endsWith('/qr.svg');
	const programm = url.pathname.startsWith('/_app/') || /^\/icon(-\d+)?\.(svg|png)$/.test(url.pathname);
	if (!fanSeite && !programm) return;

	e.respondWith(
		(async () => {
			const cache = await caches.open(CACHE);
			// unveränderliche Programmdateien: aus dem Cache, sonst laden und merken
			if (url.pathname.startsWith('/_app/immutable/')) {
				const da = await cache.match(req);
				if (da) return da;
			}
			try {
				const antwort = await fetch(req);
				if (antwort.ok) await cache.put(req, antwort.clone());
				return antwort;
			} catch (err) {
				const da = await cache.match(req, { ignoreSearch: true });
				if (da) return da;
				throw err;
			}
		})()
	);
});
