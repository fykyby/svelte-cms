import type { Sql } from 'postgres';
import { migrations } from './migrations.js';

/** Any fixed number works. It only has to be the same for every server that starts. */
const LOCK_ID = 7_283_645;

/** Runs the migrations this database doesn't have yet, all or nothing. */
export async function migrate(client: Sql): Promise<void> {
	await client.begin(async (tx) => {
		// Servers that start at the same time take turns.
		await tx`select pg_advisory_xact_lock(${LOCK_ID})`;
		await tx`create schema if not exists cms`;
		await tx`create table if not exists cms.migrations (
			name text primary key,
			applied_at timestamptz not null default now()
		)`;

		const rows = await tx<{ name: string }[]>`select name from cms.migrations`;
		const applied = new Set(rows.map(({ name }) => name));

		for (const { name, sql } of migrations) {
			if (applied.has(name)) continue;
			await tx.unsafe(sql);
			await tx`insert into cms.migrations (name) values (${name})`;
		}
	});
}
