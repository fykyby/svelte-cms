import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { betterAuth } from 'better-auth/minimal';
import type { Database } from './db/index.js';
import * as schema from './db/schema.js';

export interface AuthOptions {
	/** Signs the session cookies. Use at least 32 random characters. */
	secret: string;
	/** The address the app is served from, such as `https://example.com`. */
	origin: string;
}

/** Tells Better Auth who is signing in, for its rate limit. Set by the CMS, never by the visitor. */
export const CLIENT_IP_HEADER = 'x-cms-client-ip';

export function createAuth(
	db: Database,
	{ secret, origin }: AuthOptions,
	{ allowSignUp = false } = {}
) {
	return betterAuth({
		baseURL: origin,
		secret,
		database: drizzleAdapter(db, { provider: 'pg', schema }),
		emailAndPassword: {
			enabled: true,
			// Only on while the first admin is created. Otherwise anyone could register.
			disableSignUp: !allowSignUp,
			autoSignIn: false,
			minPasswordLength: 12
		},
		rateLimit: { enabled: true, customRules: { '/sign-in/email': { window: 60, max: 10 } } },
		advanced: { cookiePrefix: 'cms', ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] } }
	});
}
