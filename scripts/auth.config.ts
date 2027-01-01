// Only for `bun run auth:schema`, which reads the options to generate the auth tables.
import { drizzle } from 'drizzle-orm/postgres-js';
import { createAuth } from '../src/lib/server/auth.ts';
import * as schema from '../src/lib/server/db/schema.ts';

// The generator looks for `new Date()` in the source of Better Auth's functions, to give columns a
// default. Bun writes it as `new Date`, and the defaults would be missing.
// eslint-disable-next-line @typescript-eslint/unbound-method -- It is only used with `call`.
const toSource = Function.prototype.toString;
Function.prototype.toString = function () {
	return toSource.call(this).replace(/new Date\b(?!\()/g, 'new Date()');
};

export const auth = createAuth(drizzle.mock({ schema }), {
	secret: 'only-used-to-generate-the-schema',
	origin: 'http://localhost'
});
