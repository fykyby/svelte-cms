import postgres from 'postgres';
import { connect } from '../src/lib/server/db/index.js';
import { testDatabaseUrl } from './database.js';

/**
 * Creates an empty database for a file with unit tests. It is apart from the one of the end-to-end
 * tests, and `name` keeps it apart from those of the other files, as all can run at the same time.
 */
export async function connectUnitDatabase(name = '') {
	const database = new URL(testDatabaseUrl);
	database.pathname = database.pathname.replace(/_test$/, `${name && `_${name}`}_unit_test`);

	const server = new URL(database);
	server.pathname = '/postgres';
	const sql = postgres(server.href, { max: 1, onnotice: () => {} });
	const created = decodeURIComponent(database.pathname.slice(1));
	try {
		await sql`drop database if exists ${sql(created)} with (force)`;
		await sql`create database ${sql(created)}`;
	} finally {
		await sql.end();
	}
	return { ...(await connect(database.href)), url: database.href };
}
