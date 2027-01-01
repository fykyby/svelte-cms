// Better Auth generates its tables in Postgres's default schema. This moves them to the CMS's own.
import { readFile, writeFile } from 'node:fs/promises';

const file = new URL('../src/lib/server/db/auth.schema.ts', import.meta.url);
const source = await readFile(file, 'utf8');

const result = source
	.replace(/\bpgTable,\s*/, '')
	.replaceAll('pgTable(', 'cmsSchema.table(')
	.replace(
		/(from ["']drizzle-orm\/pg-core["'];\n)/,
		"$1import { cmsSchema } from './cms-schema.js';\n"
	);

if (
	result.includes('pgTable') ||
	!result.includes('./cms-schema.js') ||
	!result.includes('.defaultNow()')
) {
	throw new Error('The generated auth schema has changed shape: update this script');
}

await writeFile(file, result);
