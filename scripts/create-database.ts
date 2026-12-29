// Creates the database in DATABASE_URL if it doesn't exist, for the end-to-end tests.
import postgres from 'postgres';

const url = new URL(process.env.DATABASE_URL ?? '');
const name = decodeURIComponent(url.pathname.slice(1));

if (!name.endsWith('_test')) throw new Error(`"${name}" is not a test database`);

url.pathname = '/postgres';
const sql = postgres(url.href, { max: 1 });

try {
	const [existing] = await sql`select 1 from pg_database where datname = ${name}`;
	if (!existing) await sql`create database ${sql(name)}`;
} finally {
	await sql.end();
}
