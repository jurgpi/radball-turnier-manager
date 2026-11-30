import { desc, ilike, or } from 'drizzle-orm';
import { getDb, schema as t } from '#lib/server/db/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const q = (url.searchParams.get('q') ?? '').trim();
	const db = await getDb();
	const muster = `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
	const liste = await db
		.select({ id: t.ereignis.id, zeit: t.ereignis.zeit, benutzer: t.ereignis.benutzer, rolle: t.ereignis.rolle, typ: t.ereignis.typ, text: t.ereignis.text })
		.from(t.ereignis)
		.where(q ? or(ilike(t.ereignis.text, muster), ilike(t.ereignis.benutzer, muster), ilike(t.ereignis.typ, muster)) : undefined)
		.orderBy(desc(t.ereignis.id))
		.limit(300);
	return { liste, q };
};
