import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { migrate } from './migrate.js';
import * as schema from './schema.js';

export type Database = PostgresJsDatabase<typeof schema>;

/** Connects to the CMS database and brings its tables up to date. */
export async function connect(url: string): Promise<{ db: Database; close: () => Promise<void> }> {
	// Postgres sends a notice for every "if not exists", which would fill the log.
	const client = postgres(url, { onnotice: () => {} });

	try {
		await migrate(client);
	} catch (error) {
		await client.end();
		throw error;
	}

	return { db: drizzle(client, { schema }), close: () => client.end() };
}
