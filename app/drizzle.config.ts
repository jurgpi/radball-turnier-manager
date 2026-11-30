import { defineConfig } from 'drizzle-kit';

// Erzeugt SQL-Migrationen aus src/lib/server/db/schema.ts nach ./drizzle (npm run db:generate).
export default defineConfig({
	dialect: 'postgresql',
	schema: './src/lib/server/db/schema.ts',
	out: './drizzle'
});
