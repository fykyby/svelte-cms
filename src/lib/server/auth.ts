import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { betterAuth } from 'better-auth/minimal';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import type { Database } from './db/index.js';
import * as schema from './db/schema.js';

interface AuthOptions {
	secret: string;
	baseURL: string;
}

/** Login for the admin panel. */
export function createAuth(db: Database, { secret, baseURL }: AuthOptions) {
	return betterAuth({
		baseURL,
		secret,
		database: drizzleAdapter(db, { provider: 'pg', schema }),
		// Otherwise anyone could register and get into the admin panel.
		emailAndPassword: { enabled: true, disableSignUp: true },
		// `sveltekitCookies` has to be the last plugin.
		plugins: [sveltekitCookies(getRequestEvent)]
	});
}
