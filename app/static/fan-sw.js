// Service Worker nur für die Fan-App (Scope /runden/): Seite und Programmdateien für den Fall ohne Netz zwischenspeichern.
// Immer zuerst das Netz – nur wenn das nicht geht, der letzte gespeicherte Stand. Die Live-Daten selbst (Server-Sent Events)
// gehen nie über den Cache; den letzten Spielstand hält die Seite im Browser-Speicher.
const CACHE = 'radball-fan-v1';

self.addEventListener('install', () => self.skipWaiting());

// Erinnerung 10 Minuten vor dem Spiel der Lieblingsmannschaft (vom Server per Web Push)
self.addEventListener('push', (e) => {
	let d = {};
	try {
		d = e.data ? e.data.json() : {};
	} catch {
		d = { title: e.data?.text() ?? 'Radball' };
	}
	e.waitUntil(
		self.registration.showNotification(d.title || 'Radball', {
			body: d.body || '',
			tag: d.tag,
			icon: '/icon-192.png',
			badge: '/icon-192.png',
			data: { url: d.url || '/' }
		})
	);
});

// Tippen auf die Erinnerung öffnet die Fan-App (oder holt ein offenes Fenster nach vorne)
self.addEventListener('notificationclick', (e) => {
	e.notification.close();
	const ziel = new URL(e.notification.data?.url || '/', self.location.origin).href;
	e.waitUntil(
		(async () => {
			for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
				if (c.url.startsWith(ziel) && 'focus' in c) return c.focus();
			return self.clients.openWindow(ziel);
		})()
	);
});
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
