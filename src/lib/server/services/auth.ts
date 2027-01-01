import { parseSetCookieHeader, toCookieOptions } from 'better-auth/cookies';
import { and, eq, sql } from 'drizzle-orm';
import type { Cookies, RequestEvent } from '@sveltejs/kit';
import * as v from 'valibot';
import {
	ACCOUNT_SUSPENDED,
	CLIENT_IP_HEADER,
	CONFIRM_PASSWORD_HEADER,
	createAuth,
	type AuthOptions
} from '../auth.js';
import type { Database } from '../db/index.js';
import {
	readRole,
	VISITOR_ROLE,
	type CmsUser,
	type SiteUser,
	type UserRole
} from '../../core/users.js';
import { session, user } from '../db/schema.js';
import { canUseAdmin, createAccount } from './users.js';

/** Any fixed number works, as long as nothing else uses it. */
const FIRST_ADMIN_LOCK_ID = 7_283_646;

/** Without a role, they can't use the admin panel. */
export type SignedInUser = Omit<CmsUser, 'role'> & { role?: UserRole };

export interface Credentials {
	email: string;
	password: string;
}

/** `suspended` only comes after the right password. */
export type SignInResult = 'ok' | 'wrong-credentials' | 'suspended' | 'too-many-attempts';

/** The result of a change that needs the current password. */
export type ConfirmedChangeResult = 'ok' | 'wrong-password' | 'too-many-attempts';

const signedIn = v.object({ token: v.string() });

export type AuthService = ReturnType<typeof createAuthService>;

export function createAuthService(db: Database, options: AuthOptions) {
	const auth = createAuth(db, options);

	/** Visitors with an account don't count: the first admin can come after them. */
	async function hasUsers(from: Pick<Database, 'select'> = db): Promise<boolean> {
		return (await from.select({ id: user.id }).from(user).where(canUseAdmin).limit(1)).length > 0;
	}

	async function findUser(headers: Headers) {
		const found = (await auth.api.getSession({ headers, query: { disableRefresh: true } }))?.user;
		// Suspending ends all sessions, but someone may have logged in at the same moment.
		return found?.suspended ? undefined : found;
	}

	async function getUser(headers: Headers): Promise<SignedInUser | undefined> {
		const user = await findUser(headers);
		if (!user) return;
		const { id, name, email, role } = user;
		return { id, name, email, role: readRole(role) };
	}

	/** Better Auth only limits the number of attempts for requests to its own endpoints. */
	async function send(
		{ request, getClientAddress }: RequestEvent,
		method: 'GET' | 'POST',
		path: string,
		{ body, headers }: { body?: object; headers?: Record<string, string> }
	): Promise<Response> {
		return auth.handler(
			new Request(new URL(`/api/auth${path}`, options.origin), {
				method,
				headers: {
					...headers,
					'content-type': 'application/json',
					origin: new URL(options.origin).origin,
					cookie: request.headers.get('cookie') ?? '',
					'user-agent': request.headers.get('user-agent') ?? '',
					[CLIENT_IP_HEADER]: getClientAddress()
				},
				body: body && JSON.stringify(body)
			})
		);
	}

	/** Like `send`, and passes on the cookies of the answer. */
	async function request(
		event: RequestEvent,
		method: 'GET' | 'POST',
		path: string,
		options: { body?: object; headers?: Record<string, string> }
	): Promise<Response> {
		const response = await send(event, method, path, options);
		if (response.ok) setCookies(event.cookies, response.headers);
		return response;
	}

	const post = (event: RequestEvent, path: string, body: object) =>
		request(event, 'POST', path, { body });

	return {
		/** False until the first admin signs up. */
		hasUsers: () => hasUsers(),

		/** Who is signed in. Doesn't renew the session, as that sets cookies and queries can't. */
		getUser,

		/**
		 * Who is logged in on the site, visitors included. Reads the cookies instead of the headers, which
		 * don't have those of someone who logged in during this request.
		 */
		async getSiteUser(cookies: Cookies): Promise<SiteUser | undefined> {
			if (!hasSession(cookies)) return;
			const cookie = cookies
				.getAll()
				.map(({ name, value }) => `${name}=${encodeURIComponent(value)}`)
				.join('; ');
			const user = await findUser(new Headers({ cookie }));
			if (!user) return;
			const { id, name, email } = user;
			const role = user.role === VISITOR_ROLE ? VISITOR_ROLE : readRole(user.role);
			return role && { id, name, email, role };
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
		createFirstAdmin(input: { name: string; email: string; password: string }): Promise<boolean> {
			return db.transaction(async (tx) => {
				// Two people signing up at the same moment take turns, so only one gets in.
				await tx.execute(sql`select pg_advisory_xact_lock(${FIRST_ADMIN_LOCK_ID})`);
				if (await hasUsers(tx)) return false;

				await createAccount(tx, options, input, 'admin');
				return true;
			});
		},

		async signIn(event: RequestEvent, credentials: Credentials): Promise<SignInResult> {
			const response = await post(event, '/sign-in/email', credentials);
			return response.ok ? 'ok' : readFailedSignIn(response);
		},

		/**
		 * Only for those who can use the admin panel. For everyone else, it is as if they had no account.
		 * If they are logged in on the site, they stay so.
		 */
		async signInEditor(event: RequestEvent, credentials: Credentials): Promise<SignInResult> {
			const response = await send(event, 'POST', '/sign-in/email', { body: credentials });
			if (!response.ok) {
				const result = await readFailedSignIn(response);
				if (result !== 'suspended') return result;
				const email = credentials.email.toLowerCase();
				const isEditor = await db.$count(user, and(eq(user.email, email), canUseAdmin));
				return isEditor ? 'suspended' : 'wrong-credentials';
			}

			const { token } = v.parse(signedIn, await response.json());
			const [editor] = await db
				.select({ id: user.id })
				.from(session)
				.innerJoin(user, eq(user.id, session.userId))
				.where(and(eq(session.token, token), canUseAdmin));
			if (!editor) {
				await db.delete(session).where(eq(session.token, token));
				return 'wrong-credentials';
			}

			setCookies(event.cookies, response.headers);
			return 'ok';
		},

		/** Whether the app can send emails, which resetting a password and changing an email need. */
		canSendEmail: !!options.email,

		/** Emails a link to choose a new password. Doesn't tell if there is no such account. */
		async requestPasswordReset(
			event: RequestEvent,
			email: string
		): Promise<'ok' | 'too-many-attempts'> {
			const response = await post(event, '/request-password-reset', { email });
			if (response.ok) return 'ok';
			if (response.status === 429) return 'too-many-attempts';
			throw await failure('Requesting a password reset', response);
		},

		/** Sets a new password with the token from the email, and signs the user out everywhere. */
		async resetPassword(
			event: RequestEvent,
			input: { token: string; newPassword: string }
		): Promise<'ok' | 'invalid-token' | 'too-many-attempts'> {
			const response = await post(event, '/reset-password', input);
			if (response.ok) return 'ok';
			if (response.status === 429) return 'too-many-attempts';
			if (await hasCode(response, 'INVALID_TOKEN', 'USER_NOT_FOUND')) return 'invalid-token';
			throw await failure('Resetting the password', response);
		},

		async changeName(event: RequestEvent, name: string): Promise<void> {
			const response = await post(event, '/update-user', { name });
			if (!response.ok) throw await failure('Changing the name', response);
		},

		/** Emails a link to the new address. The signed-in user's email changes once it is used. */
		async requestEmailChange(
			event: RequestEvent,
			email: string
		): Promise<'ok' | 'taken' | 'too-many-attempts'> {
			const newEmail = email.toLowerCase();
			const response = await post(event, '/change-email', { newEmail });

			if (response.status === 429) return 'too-many-attempts';
			if (!response.ok) throw await failure('Changing the email', response);

			// Better Auth reports success for an address of someone else, but sends nothing.
			const [other] = await db.select({ id: user.id }).from(user).where(eq(user.email, newEmail));
			return other ? 'taken' : 'ok';
		},

		/**
		 * Changes the email with the token from the link and the password of the account it is for.
		 * Works without being signed in.
		 */
		async confirmEmail(
			event: RequestEvent,
			{ token, password }: { token: string; password: string }
		): Promise<ConfirmedChangeResult | 'invalid-token'> {
			const query = new URLSearchParams({ token });
			const response = await request(event, 'GET', `/verify-email?${query}`, {
				headers: { [CONFIRM_PASSWORD_HEADER]: encodeURIComponent(password) }
			});
			if (response.ok) return 'ok';

			const isInvalid = await hasCode(
				response,
				'INVALID_TOKEN',
				'TOKEN_EXPIRED',
				'USER_NOT_FOUND',
				// Someone else is signed in.
				'INVALID_USER'
			);
			if (isInvalid) return 'invalid-token';
			return readConfirmedChange('Confirming the email', response);
		},

		/** Changes the password of the signed-in user, and signs them out on other devices. */
		async changePassword(
			event: RequestEvent,
			input: { currentPassword: string; newPassword: string }
		): Promise<ConfirmedChangeResult> {
			const response = await post(event, '/change-password', input);
			if (!response.ok) return readConfirmedChange('Changing the password', response);

			// Better Auth can do this in the same step, but then replaces this session too. The rest
			// of the request would still have the old one.
			await auth.api.revokeOtherSessions({ headers: event.request.headers });
			return 'ok';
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

/** Whether a request may come from someone who is logged in, without asking the database. */
export const hasSession = (cookies: Cookies): boolean =>
	cookies.getAll().some(({ name }) => name.endsWith('cms.session_token'));

async function readFailedSignIn(response: Response): Promise<SignInResult> {
	if (response.status === 429) return 'too-many-attempts';
	if (response.status === 401) return 'wrong-credentials';
	if (await hasCode(response, ACCOUNT_SUSPENDED)) return 'suspended';
	throw await failure('Sign-in', response);
}

async function readConfirmedChange(
	action: string,
	response: Response
): Promise<ConfirmedChangeResult> {
	if (response.status === 429) return 'too-many-attempts';
	if (await hasCode(response, 'INVALID_PASSWORD')) return 'wrong-password';
	throw await failure(action, response);
}

/** Whether Better Auth refused the request for one of these reasons. */
async function hasCode(response: Response, ...codes: string[]): Promise<boolean> {
	const body: unknown = await response
		.clone()
		.json()
		.catch(() => undefined);
	return (
		typeof body === 'object' && body !== null && 'code' in body && codes.includes(String(body.code))
	);
}

async function failure(action: string, response: Response): Promise<Error> {
	return new Error(`${action} failed with status ${response.status}: ${await response.text()}`);
}

function setCookies(cookies: Cookies, headers: Headers): void {
	for (const [name, attributes] of parseSetCookieHeader(headers.get('set-cookie') ?? '')) {
		cookies.set(name, attributes.value, {
			...toCookieOptions(attributes),
			path: attributes.path ?? '/'
		});
	}
}
