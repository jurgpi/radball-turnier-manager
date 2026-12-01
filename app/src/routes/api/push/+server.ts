// Fan-App: Erinnerungen an- und abmelden (öffentlich – gespeichert wird nur die anonyme Push-Adresse des Geräts).
import { json } from '@sveltejs/kit';
import { aboGueltig, aboLoeschen, aboSpeichern, pushAktiv, pushSchluessel } from '#lib/server/push.ts';
import type { RequestHandler } from './$types';

/** Öffentlicher Schlüssel für die Anmeldung im Browser (oder 404, wenn Erinnerungen nicht eingerichtet sind). */
export const GET: RequestHandler = () =>
	pushAktiv() ? json({ schluessel: pushSchluessel() }) : json({ fehler: 'Erinnerungen sind auf diesem Server nicht eingerichtet.' }, { status: 404 });

/** An- bzw. ummelden: { abo, mannschaften } */
export const POST: RequestHandler = async ({ request }) => {
	if (!pushAktiv()) return json({ fehler: 'Erinnerungen sind nicht eingerichtet.' }, { status: 404 });
	const d = (await request.json().catch(() => null)) as { abo?: unknown; mannschaften?: unknown } | null;
	if (!d || !aboGueltig(d.abo) || !Array.isArray(d.mannschaften)) return json({ fehler: 'Ungültige Anmeldung.' }, { status: 400 });
	await aboSpeichern(d.abo, d.mannschaften.map(Number));
	return new Response(null, { status: 204 });
};

/** Abmelden: { endpoint } */
export const DELETE: RequestHandler = async ({ request }) => {
	const d = (await request.json().catch(() => null)) as { endpoint?: unknown } | null;
	if (typeof d?.endpoint === 'string') await aboLoeschen(d.endpoint);
	return new Response(null, { status: 204 });
};
