// Gives the end-to-end tests an empty database. Only touches one whose name ends in `_test`.
import postgres from 'postgres';

const url = new URL(process.env.DATABASE_URL ?? '');
const name = decodeURIComponent(url.pathname.slice(1));

if (!name.endsWith('_test')) throw new Error(`"${name}" is not a test database`);

url.pathname = '/postgres';
const sql = postgres(url.href, { max: 1, onnotice: () => {} });

try {
	await sql`drop database if exists ${sql(name)} with (force)`;
	await sql`create database ${sql(name)}`;
} finally {
	await sql.end();
}
