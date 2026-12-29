import { defineConfig } from 'drizzle-kit';

export default defineConfig({
	schema: './src/lib/server/db/schema.ts',
	out: './drizzle',
	dialect: 'postgresql',
	schemaFilter: ['cms'],
	// Only `db:studio` connects to the database.
	dbCredentials: { url: process.env.DATABASE_URL ?? '' }
});
