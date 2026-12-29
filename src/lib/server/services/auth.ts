import { parseSetCookieHeader, toCookieOptions } from 'better-auth/cookies';
import { count, sql } from 'drizzle-orm';
import type { Cookies, RequestEvent } from '@sveltejs/kit';
import { CLIENT_IP_HEADER, createAuth, type AuthOptions } from '../auth.js';
import type { Database } from '../db/index.js';
import { user } from '../db/schema.js';

/** Any fixed number works, as long as nothing else uses it. */
const FIRST_ADMIN_LOCK_ID = 7_283_646;

export interface Admin {
	name: string;
	email: string;
}

export type SignInResult = 'ok' | 'wrong-credentials' | 'too-many-attempts';

export type AuthService = ReturnType<typeof createAuthService>;

export function createAuthService(db: Database, options: AuthOptions) {
	const auth = createAuth(db, options);

	async function hasUsers(from: Pick<Database, 'select'> = db): Promise<boolean> {
		const [row] = await from.select({ users: count() }).from(user);
		return (row?.users ?? 0) > 0;
	}

	return {
		/** False until the first admin signs up. */
		hasUsers: () => hasUsers(),

		/** Who is signed in. Doesn't renew the session, as that sets cookies and queries can't. */
		async getAdmin(headers: Headers): Promise<Admin | undefined> {
			const session = await auth.api.getSession({ headers, query: { disableRefresh: true } });
			return session ? { name: session.user.name, email: session.user.email } : undefined;
		},

		/** Extends the session of someone who is using the admin panel. */
		async renewSession({ request, cookies }: RequestEvent): Promise<void> {
			const { headers } = await auth.api.getSession({
				headers: request.headers,
				returnHeaders: true
			});
			setCookies(cookies, headers);
		},

		/** Creates the first admin. Returns false if there is already a user. */
		createFirstAdmin(input: Admin & { password: string }): Promise<boolean> {
			return db.transaction(async (tx) => {
				// Two people signing up at the same moment take turns, so only one gets in.
				await tx.execute(sql`select pg_advisory_xact_lock(${FIRST_ADMIN_LOCK_ID})`);
				if (await hasUsers(tx)) return false;

				await createAuth(tx, options, { allowSignUp: true }).api.signUpEmail({ body: input });
				return true;
			});
		},

		async signIn(
			event: RequestEvent,
			credentials: { email: string; password: string }
		): Promise<SignInResult> {
			// Better Auth only limits the number of attempts for requests to its own endpoints.
			const response = await auth.handler(
				new Request(new URL('/api/auth/sign-in/email', options.origin), {
					method: 'POST',
					headers: {
						'content-type': 'application/json',
						origin: new URL(options.origin).origin,
						'user-agent': event.request.headers.get('user-agent') ?? '',
						[CLIENT_IP_HEADER]: event.getClientAddress()
					},
					body: JSON.stringify(credentials)
				})
			);

			if (response.ok) {
				setCookies(event.cookies, response.headers);
				return 'ok';
			}
			if (response.status === 429) return 'too-many-attempts';
			if (response.status === 401) return 'wrong-credentials';
			throw new Error(`Sign-in failed with status ${response.status}: ${await response.text()}`);
		},

		async signOut({ request, cookies }: RequestEvent): Promise<void> {
			const { headers } = await auth.api.signOut({
				headers: request.headers,
				returnHeaders: true
			});
			setCookies(cookies, headers);
		}
	};
}

function setCookies(cookies: Cookies, headers: Headers): void {
	for (const [name, attributes] of parseSetCookieHeader(headers.get('set-cookie') ?? '')) {
		cookies.set(name, attributes.value, {
			...toCookieOptions(attributes),
			path: attributes.path ?? '/'
		});
	}
}
