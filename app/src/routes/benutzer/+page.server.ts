import { fail } from '@sveltejs/kit';
import { asc, eq } from 'drizzle-orm';
import { getDb, schema as t } from '#lib/server/db/index.ts';
import { protokoll } from '#lib/server/turnier.ts';
import { ROLLEN, istRolle } from '#lib/rollen.ts';
import { PIN_ROLLEN, pinHash } from '#lib/server/auth.ts';
import { istHalle } from '#lib/server/modus.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const db = await getDb();
	const liste = await db.select().from(t.benutzer).orderBy(asc(t.benutzer.name));
	const pins = await db.select({ rolle: t.rollenPin.rolle, geaendert: t.rollenPin.geaendert }).from(t.rollenPin);
	return {
		liste,
		ich: locals.benutzer!.id,
		rollen: ROLLEN,
		pins: PIN_ROLLEN.map((r) => ({ rolle: r, name: ROLLEN[r], geaendert: pins.find((p) => p.rolle === r)?.geaendert ?? null }))
	};
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function laden(id: number) {
	return (await getDb()).query.benutzer.findFirst({ where: eq(t.benutzer.id, id) });
}

export const actions: Actions = {
	// Rollen-PIN für die Notfall-Anmeldung am Hallen-Laptop (nur am Server änderbar, wird auf den Laptop gespiegelt)
	pin: async ({ request }) => {
		if (istHalle()) return fail(400, { fehler: 'PINs werden am Server verwaltet.' });
		const f = await request.formData();
		const rolle = String(f.get('rolle'));
		const pin = String(f.get('pin') ?? '').trim();
		if (!(PIN_ROLLEN as readonly string[]).includes(rolle)) return fail(400, { fehler: 'Für diese Rolle gibt es keine PIN.' });
		const name = ROLLEN[rolle as keyof typeof ROLLEN];
		const db = await getDb();
		if (f.get('loeschen')) {
			await db.delete(t.rollenPin).where(eq(t.rollenPin.rolle, rolle));
			await protokoll('pin.loeschen', `Rollen-PIN gelöscht: ${name}`);
			return { ok: `PIN für ${name} gelöscht – PIN-Anmeldungen dieser Rolle enden.` };
		}
		if (!/^\d{6,12}$/.test(pin)) return fail(400, { fehler: 'Die PIN muss aus 6 bis 12 Ziffern bestehen.' });
		const hash = pinHash(pin);
		const geaendert = new Date();
		await db.insert(t.rollenPin).values({ rolle, hash, geaendert }).onConflictDoUpdate({ target: t.rollenPin.rolle, set: { hash, geaendert } });
		await protokoll('pin.setzen', `Rollen-PIN gesetzt: ${name}`);
		return { ok: `PIN für ${name} gespeichert. Bisherige PIN-Anmeldungen dieser Rolle enden.` };
	},
	anlegen: async ({ request }) => {
		const f = await request.formData();
		const name = String(f.get('name') ?? '').trim();
		const email = String(f.get('email') ?? '').trim().toLowerCase();
		const rolle = String(f.get('rolle'));
		if (!name) return fail(400, { fehler: 'Bitte einen Namen eingeben.' });
		if (!EMAIL.test(email)) return fail(400, { fehler: 'Bitte eine gültige E-Mail-Adresse eingeben.' });
		if (!istRolle(rolle)) return fail(400, { fehler: 'Bitte eine Rolle wählen.' });
		const db = await getDb();
		if (await db.query.benutzer.findFirst({ where: eq(t.benutzer.email, email) })) return fail(400, { fehler: 'Diese E-Mail-Adresse ist schon eingetragen.' });
		const [b] = await db.insert(t.benutzer).values({ name, email, rolle }).returning();
		await protokoll('benutzer.anlegen', `Benutzer angelegt: ${name} (${ROLLEN[rolle]})`, { id: b.id });
		return { ok: `${name} ist eingetragen und kann sich jetzt mit Google anmelden.` };
	},

	rolle: async ({ request, locals }) => {
		const f = await request.formData();
		const id = Number(f.get('id'));
		const rolle = String(f.get('rolle'));
		if (!istRolle(rolle)) return fail(400, { fehler: 'Unbekannte Rolle.' });
		if (id === locals.benutzer!.id) return fail(400, { fehler: 'Die eigene Rolle kann man nicht selbst ändern.' });
		const b = await laden(id);
		if (!b) return fail(404, { fehler: 'Benutzer nicht gefunden.' });
		await (await getDb()).update(t.benutzer).set({ rolle }).where(eq(t.benutzer.id, id));
		await protokoll('benutzer.rolle', `Rolle geändert: ${b.name} → ${ROLLEN[rolle]}`, { id });
		return { ok: `${b.name} ist jetzt ${ROLLEN[rolle]}.` };
	},

	aktiv: async ({ request, locals }) => {
		const f = await request.formData();
		const id = Number(f.get('id'));
		const aktiv = f.get('aktiv') === '1';
		if (id === locals.benutzer!.id) return fail(400, { fehler: 'Man kann sich nicht selbst sperren.' });
		const b = await laden(id);
		if (!b) return fail(404, { fehler: 'Benutzer nicht gefunden.' });
		const db = await getDb();
		await db.update(t.benutzer).set({ aktiv }).where(eq(t.benutzer.id, id));
		if (!aktiv) await db.delete(t.sitzung).where(eq(t.sitzung.benutzerId, id)); // sofort abmelden
		await protokoll('benutzer.aktiv', `${aktiv ? 'Entsperrt' : 'Gesperrt'}: ${b.name}`, { id });
		return { ok: `${b.name} ist ${aktiv ? 'wieder freigeschaltet' : 'gesperrt und abgemeldet'}.` };
	}
};
