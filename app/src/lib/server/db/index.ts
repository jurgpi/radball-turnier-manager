// Datenbankverbindung: PostgreSQL (Azure), wenn DATABASE_URL mit postgres:// beginnt,
// sonst PGlite (eingebettetes PostgreSQL) im Ordner DATABASE_URL bzw. ./data/pglite.
// Beim ersten Zugriff werden die Migrationen aus ./drizzle eingespielt.
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import * as schema from './schema';

type Db = Awaited<ReturnType<typeof open>>;
let pending: Promise<Db> | null = null;

async function open() {
	const url = process.env.DATABASE_URL ?? '';
	const migrationsFolder = resolve(process.cwd(), 'drizzle');
	if (/^postgres(ql)?:\/\//.test(url)) {
		const { default: postgres } = await import('postgres');
		const { drizzle } = await import('drizzle-orm/postgres-js');
		const { migrate } = await import('drizzle-orm/postgres-js/migrator');
		// Verschlüsselung über die Adresse steuerbar: ?sslmode=disable im privaten Netz bzw. lokal, sonst erzwungen.
		const ohneSsl = /[?&]sslmode=disable\b/.test(url) || url.includes('localhost');
		const client = postgres(url.replace(/([?&])sslmode=[^&]*&?/, '$1').replace(/[?&]$/, ''), { max: 5, ssl: ohneSsl ? false : 'require' });
		const db = drizzle(client, { schema });
		await migrate(db, { migrationsFolder });
		return db as unknown as ReturnType<typeof import('drizzle-orm/pglite').drizzle<typeof schema>>;
	}
	const dir = resolve(process.cwd(), url || 'data/pglite');
	mkdirSync(dir, { recursive: true });
	const { PGlite } = await import('@electric-sql/pglite');
	const { drizzle } = await import('drizzle-orm/pglite');
	const { migrate } = await import('drizzle-orm/pglite/migrator');
	const db = drizzle(new PGlite(dir), { schema });
	await migrate(db, { migrationsFolder });
	return db;
}

/** Liefert die (einmalig geöffnete und migrierte) Datenbank. */
export function getDb(): Promise<Db> {
	pending ??= open().then(async (db) => {
		if (process.env.SEED_DEMO !== '0') {
			const { seedDemo } = await import('../seed');
			await seedDemo(db);
		}
		// laufende Spieluhren nach einem Neustart wieder überwachen (erst nachdem getDb() fertig ist)
		setTimeout(() => void import('../uhr.ts').then((m) => m.uhrenWiederaufnehmen()).catch(console.error), 0);
		return db;
	});
	return pending;
}

export { schema };
