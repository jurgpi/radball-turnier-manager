// Hallen-Laptop: Übersicht für den Laptop selbst (Hauptfenster des Windows-Programms).
// Verbindung zum Server, Adressen für die Geräte im Hallen-WLAN (mit QR-Code), Runden mit direkten Links.
import { error } from '@sveltejs/kit';
import { networkInterfaces } from 'node:os';
import QRCode from 'qrcode';
import { asc, desc, eq } from 'drizzle-orm';
import { getDb, schema as t } from '#lib/server/db/index.ts';
import { offeneAenderungen, verbindung } from '#lib/server/halle.ts';
import { istHalle, istOnline, serverUrl } from '#lib/server/modus.ts';
import type { PageServerLoad } from './$types';

/** IPv4-Adressen des Laptops im lokalen Netz (ohne Loopback und ohne Link-Local 169.254.x.x). */
function lanAdressen() {
	const aus: { name: string; ip: string }[] = [];
	for (const [name, liste] of Object.entries(networkInterfaces()))
		for (const a of liste ?? []) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) aus.push({ name, ip: a.address });
	return aus;
}

export const load: PageServerLoad = async ({ url }) => {
	if (!istHalle()) error(404, 'Diese Seite gibt es nur am Hallen-Laptop.');
	const port = url.port || process.env.PORT || '3000';
	const adressen = await Promise.all(
		lanAdressen().map(async (a) => {
			const adresse = `http://${a.ip}:${port}`;
			return { ...a, adresse, qr: await QRCode.toString(adresse, { type: 'svg', margin: 1 }) };
		})
	);
	const db = await getDb();
	// Runden: die nächsten bzw. heutigen zuerst
	const runden = await db
		.select({ id: t.runde.id, nr: t.runde.nr, ort: t.runde.ort, datum: t.runde.datum, bewerb: t.bewerb.name, art: t.bewerb.art })
		.from(t.runde)
		.innerJoin(t.bewerb, eq(t.bewerb.id, t.runde.bewerbId))
		.orderBy(desc(t.runde.datum), asc(t.runde.nr));
	return {
		server: serverUrl(),
		online: istOnline(),
		letzterAbgleich: verbindung.letzterAbgleich,
		fehler: verbindung.fehler,
		offen: await offeneAenderungen(),
		adressen,
		runden
	};
};
