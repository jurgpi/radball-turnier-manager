// Einladungslinks: Die Administration erzeugt einen Link mit Rolle, die eingeladene Person meldet sich damit selbst mit Google an.
// Jeder Link gilt für eine Person und nur befristet. Gespeichert wird nur der Hash – der Link selbst ist einmal beim Erstellen sichtbar.
import { createHash, randomBytes } from 'node:crypto';
import { and, asc, eq, gt, lte } from 'drizzle-orm';
import { getDb, schema as t } from './db/index.ts';

/** Rollen, die man per Link vergeben darf – bewusst nicht die Administration (ein weitergeleiteter Link gäbe sonst vollen Zugriff). */
export const EINLADUNG_ROLLEN = ['gericht', 'kommissaer', 'leitung'] as const;
export const EINLADUNG_TAGE = [1, 7, 30] as const;

const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const gueltig = (token: string) => and(eq(t.einladung.hash, hash(token)), gt(t.einladung.ablauf, new Date()));

export async function einladungErstellen(rolle: string, notiz: string, tage: number, von: string) {
	const db = await getDb();
	await db.delete(t.einladung).where(lte(t.einladung.ablauf, new Date())); // abgelaufene aufräumen
	const token = randomBytes(24).toString('base64url');
	const ablauf = new Date(Date.now() + tage * 24 * 3600_000);
	await db.insert(t.einladung).values({ hash: hash(token), rolle, notiz, erstelltVon: von, ablauf });
	return { token, ablauf };
}

export async function offeneEinladungen() {
	const e = t.einladung;
	return (await getDb()).select({ id: e.id, rolle: e.rolle, notiz: e.notiz, von: e.erstelltVon, ablauf: e.ablauf }).from(e).where(gt(e.ablauf, new Date())).orderBy(asc(e.ablauf));
}

/** Nur ansehen (z. B. Einladungsseite, Link-Vorschau im Messenger) – verbraucht den Link nicht. */
export async function einladungLesen(token: string) {
	return (await (await getDb()).query.einladung.findFirst({ where: gueltig(token) })) ?? null;
}

export async function einladungZurueckziehen(id: number) {
	const [e] = await (await getDb()).delete(t.einladung).where(eq(t.einladung.id, id)).returning();
	return e ?? null;
}

/**
 * Link einlösen: Benutzer mit der Rolle der Einladung anlegen und den Link verbrauchen (beides zusammen oder gar nicht).
 * Gibt es zur E-Mail schon ein Konto, passiert nichts – eine Einladung hebt weder eine Sperre auf noch ändert sie eine Rolle.
 */
export async function einladungEinloesen(token: string, emailRoh: string, name: string) {
	const db = await getDb();
	const email = emailRoh.trim().toLowerCase();
	return db.transaction(async (tx) => {
		if (await tx.query.benutzer.findFirst({ where: eq(t.benutzer.email, email) })) return null;
		const [e] = await tx.delete(t.einladung).where(gueltig(token)).returning();
		if (!e || !(EINLADUNG_ROLLEN as readonly string[]).includes(e.rolle)) return null;
		const [b] = await tx.insert(t.benutzer).values({ name: name.trim() || email, email, rolle: e.rolle, letzteAnmeldung: new Date() }).returning();
		return { benutzer: b, von: e.erstelltVon };
	});
}
