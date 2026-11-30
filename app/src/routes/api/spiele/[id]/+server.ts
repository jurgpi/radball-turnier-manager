// Aktionen des Wettkampfgerichts für ein Spiel (Uhr, Tore, Strafen …). Antwort: 204 oder Fehlermeldung.
import { json } from '@sveltejs/kit';
import { aktion, UhrFehler, type Aktion } from '#lib/server/uhr.ts';
import type { RequestHandler } from './$types';

const ERLAUBT = new Set(['start', 'stopp', 'korrektur', 'halbzeit', 'tor', 'torMinus', 'strafe', 'rueckgaengig', 'ende', 'hupe']);
const SEITEN = new Set(['heim', 'gast']);
const STRAFEN = new Set(['Verwarnung', '4-m-Strafstoß', 'Ausschluss']);

export const POST: RequestHandler = async ({ params, request }) => {
	const a = (await request.json().catch(() => null)) as Aktion | null;
	if (!a || !ERLAUBT.has(a.art)) return json({ fehler: 'Unbekannte Aktion.' }, { status: 400 });
	if ('seite' in a && !SEITEN.has(a.seite)) return json({ fehler: 'Ungültige Seite.' }, { status: 400 });
	if (a.art === 'strafe' && !STRAFEN.has(a.detail)) return json({ fehler: 'Ungültige Strafe.' }, { status: 400 });
	if (a.art === 'korrektur' && !(Number.isFinite(a.ms) && Math.abs(a.ms) <= 600_000)) return json({ fehler: 'Ungültige Korrektur.' }, { status: 400 });
	try {
		await aktion(Number(params.id), a);
		return new Response(null, { status: 204 });
	} catch (e) {
		if (e instanceof UhrFehler) return json({ fehler: e.message }, { status: 409 });
		throw e;
	}
};
