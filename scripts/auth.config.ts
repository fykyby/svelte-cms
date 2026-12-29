// Only for `npm run auth:schema`, which reads the options to generate the auth tables.
import { drizzle } from 'drizzle-orm/postgres-js';
import { createAuth } from '../src/lib/server/auth.ts';
import * as schema from '../src/lib/server/db/schema.ts';

export const auth = createAuth(drizzle.mock({ schema }), {
	secret: 'only-used-to-generate-the-schema',
	baseURL: 'http://localhost'
});
