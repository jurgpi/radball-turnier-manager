import { fail, redirect } from '@sveltejs/kit';
import { dev } from '$app/env';
import { eq } from 'drizzle-orm';
import { googleAktiv, PIN_ROLLEN, pinSitzungAnlegen, pinStimmt, sichererZiel, sitzungAnlegen } from '#lib/server/auth.ts';
import { istHalle, serverUrl } from '#lib/server/modus.ts';
import { getDb, schema as t } from '#lib/server/db/index.ts';
import { protokoll } from '#lib/server/turnier.ts';
import { ROLLEN, istRolle } from '#lib/rollen.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const ziel = sichererZiel(url.searchParams.get('ziel'));
	if (locals.benutzer) redirect(303, ziel);
	// Hallen-Laptop: welche Rollen haben eine PIN? (Notfall-Anmeldung)
	const pinRollen = istHalle()
		? (await (await getDb()).select({ rolle: t.rollenPin.rolle }).from(t.rollenPin)).map((p) => ({ rolle: p.rolle, name: ROLLEN[p.rolle as keyof typeof ROLLEN] ?? p.rolle }))
		: [];
	return { ziel, google: googleAktiv() && !istHalle(), halle: istHalle() ? serverUrl() : null, pinRollen, test: dev, fehler: url.searchParams.get('fehler'), rollen: ROLLEN };
};

// Schutz gegen Durchprobieren: nach 5 falschen PINs 10 Minuten Sperre (je Gerät und insgesamt)
const SPERRE_MS = 10 * 60_000;
const versuche = new Map<string, { n: number; bis: number }>();
function gesperrt(schluessel: string) {
	const v = versuche.get(schluessel);
	return !!v && v.n >= 5 && v.bis > Date.now();
}
function fehlversuch(schluessel: string) {
	const v = versuche.get(schluessel);
	const neu = !v || v.bis < Date.now() ? { n: 1, bis: Date.now() + SPERRE_MS } : { n: v.n + 1, bis: Date.now() + SPERRE_MS };
	versuche.set(schluessel, neu);
}

export const actions: Actions = {
	// Hallen-Laptop: Notfall-Anmeldung mit Rollen-PIN (funktioniert auch ohne Internet)
	pin: async ({ request, cookies, url, getClientAddress }) => {
		if (!istHalle()) return fail(404, { fehler: 'PIN-Anmeldung gibt es nur am Hallen-Laptop.' });
		const geraet = `geraet:${getClientAddress()}`;
		if (gesperrt(geraet) || gesperrt('alle')) return fail(429, { fehler: 'Zu viele falsche PINs – bitte 10 Minuten warten.' });
		const f = await request.formData();
		const name = String(f.get('name') ?? '').trim().replace(/\s+/g, ' ');
		const rolle = String(f.get('rolle'));
		const pin = String(f.get('pin') ?? '').trim();
		if (name.length < 2 || name.length > 40) return fail(400, { fehler: 'Bitte deinen Namen eingeben (2–40 Zeichen).', name });
		if (!(PIN_ROLLEN as readonly string[]).includes(rolle)) return fail(400, { fehler: 'Bitte eine Rolle wählen.', name });
		const gespeichert = await (await getDb()).query.rollenPin.findFirst({ where: eq(t.rollenPin.rolle, rolle) });
		if (!gespeichert || !pinStimmt(pin, gespeichert.hash)) {
			fehlversuch(geraet);
			fehlversuch('alle');
			await protokoll('anmeldung.pin.falsch', `Falsche PIN bei der Notfall-Anmeldung (${ROLLEN[rolle as keyof typeof ROLLEN]}, Name „${name}“)`);
			return fail(400, { fehler: 'PIN falsch.', name });
		}
		versuche.delete(geraet);
		await pinSitzungAnlegen(name, rolle, gespeichert.geaendert, cookies, url.protocol === 'https:');
		await protokoll('anmeldung.pin', `Notfall-Anmeldung mit PIN: ${name} (${ROLLEN[rolle as keyof typeof ROLLEN]})`, null, { name: `${name} (PIN)`, rolle });
		redirect(303, sichererZiel(String(f.get('ziel') ?? '/')));
	},

	// Nur in der Entwicklung: als Testbenutzer einer Rolle anmelden (ohne Google)
	test: async ({ request, cookies, url }) => {
		if (!dev) return fail(404);
		const f = await request.formData();
		const rolle = String(f.get('rolle'));
		if (!istRolle(rolle)) return fail(400, { fehler: 'Unbekannte Rolle.' });
		const db = await getDb();
		const email = `test-${rolle}@lokal.invalid`;
		let b = await db.query.benutzer.findFirst({ where: eq(t.benutzer.email, email) });
		b ??= (await db.insert(t.benutzer).values({ name: `Test ${ROLLEN[rolle]}`, email, rolle }).returning())[0];
		await sitzungAnlegen(b.id, cookies, url.protocol === 'https:');
		await protokoll('anmeldung', `Test-Anmeldung: ${b.name}`, null, { name: b.name, rolle: b.rolle });
		redirect(303, sichererZiel(String(f.get('ziel') ?? '/')));
	}
};
