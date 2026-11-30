import { redirect } from '@sveltejs/kit';
import { AnmeldeFehler, benutzerZurEmail, googleRueckkehr, sitzungAnlegen } from '#lib/server/auth.ts';
import { protokoll } from '#lib/server/turnier.ts';
import type { RequestHandler } from './$types';

const zurueck = (fehler: string) => redirect(303, `/login?fehler=${encodeURIComponent(fehler)}`);

export const GET: RequestHandler = async ({ url, cookies }) => {
	let r: Awaited<ReturnType<typeof googleRueckkehr>>;
	try {
		r = await googleRueckkehr(url, cookies);
	} catch (e) {
		if (e instanceof AnmeldeFehler) zurueck(e.message);
		throw e;
	}
	const b = await benutzerZurEmail(r.email, r.name);
	if (!b) {
		await protokoll('anmeldung.abgelehnt', 'Anmeldung abgelehnt: Google-Konto nicht freigeschaltet');
		zurueck('Dieses Google-Konto ist nicht freigeschaltet. Bitte die Turnierleitung um Zugang bitten.');
		return new Response(null); // nie erreicht
	}
	await sitzungAnlegen(b.id, cookies, url.protocol === 'https:');
	await protokoll('anmeldung', `Anmeldung: ${b.name}`, null, { name: b.name, rolle: b.rolle });
	redirect(303, r.ziel);
};
