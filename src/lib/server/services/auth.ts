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
import type { TwoFactorSetup } from '../../core/credentials.js';
import { isLanguage, type Language } from '../../core/language.js';
import type { Database } from '../db/index.js';
import { ADMIN_ROLE, VISITOR_ROLE, type AdminUser, type SiteUser } from '../../core/users.js';
import { roles, session, user } from '../db/schema.js';
import { setLanguage } from '../language.js';
import { canUseAdmin, createAccount } from './users.js';

/** Any fixed number works, as long as nothing else uses it. */
const FIRST_ADMIN_LOCK_ID = 7_283_646;

/** Without a role, they can't use the admin panel. */
export type SignedInUser = Omit<AdminUser, 'role'> & { role?: string };

export interface Credentials {
	email: string;
	password: string;
}

/**
 * `suspended` and `code-required` only come after the right password. With the latter, nobody is signed
 * in until `confirmSignIn` gets a code.
 */
export type SignInResult =
	'ok' | 'code-required' | 'wrong-credentials' | 'suspended' | 'too-many-attempts';

/**
 * `expired` means that they have to start with the password again: after 10 minutes, or 5 wrong codes.
 * `locked` comes after 10 wrong codes in a row, for 15 minutes.
 */
export type ConfirmSignInResult =
	'ok' | 'wrong-code' | 'expired' | 'locked' | 'suspended' | 'too-many-attempts';

/** The result of a change that needs the current password. */
export type ConfirmedChangeResult = 'ok' | 'wrong-password' | 'too-many-attempts';

/** What turning on two-factor authentication came to. `expired` means that there is nothing to confirm. */
export type ConfirmTwoFactorResult = 'ok' | 'wrong-code' | 'expired' | 'too-many-attempts';

const signedIn = v.object({ token: v.string() });
const codeRequired = v.object({ twoFactorRedirect: v.literal(true) });
const newBackupCodes = v.object({ backupCodes: v.array(v.string()) });
const newTwoFactor = v.object({ ...newBackupCodes.entries, totpURI: v.string() });

/** What says who sent a request. */
type Sender = Pick<RequestEvent, 'request' | 'cookies'>;

export type AuthService = ReturnType<typeof createAuthService>;

export function createAuthService(db: Database, options: AuthOptions) {
	const auth = createAuth(db, options);

	/** Visitors with an account don't count: the first admin can come after them. */
	async function hasUsers(from: Pick<Database, 'select'> = db): Promise<boolean> {
		return (await from.select({ id: user.id }).from(user).where(canUseAdmin).limit(1)).length > 0;
	}

	type Session = Awaited<ReturnType<typeof auth.api.getSession>>;

	// Suspending ends all sessions, but someone may have logged in at the same moment.
	async function readUser(session: Session) {
		if (!session || session.user.suspended) return;
		const { id, name, email, role, language } = session.user;
		return {
			id,
			name,
			email,
			role,
			language: isLanguage(language) ? language : undefined,
			permissions: await findPermissions(role)
		};
	}

	/**
	 * What a role allows. Undefined for those who can't use the admin panel, such as visitors. Read for
	 * each request, so that changes to a role work at once.
	 */
	async function findPermissions(role: unknown): Promise<readonly string[] | undefined> {
		if (typeof role !== 'string' || role === VISITOR_ROLE) return;
		if (role === ADMIN_ROLE) return [];
		const [found] = await db
			.select({ permissions: roles.permissions })
			.from(roles)
			.where(eq(roles.id, role));
		return found?.permissions;
	}

	/** Who sent a request, as far as that is known. Never longer, as suspending works at once. */
	const senders = new WeakMap<Request, { token: string; user: ReturnType<typeof readUser> }>();

	/** Only for requests that just read: others can change the user, and then show what is new. */
	function rememberSender({ request, cookies }: Sender, user: ReturnType<typeof readUser>) {
		const token = readSessionToken(cookies);
		if (token && request.method === 'GET') senders.set(request, { token, user });
	}

	/**
	 * Asks the database once for a request. Reads the cookies instead of the headers, which don't have
	 * those of someone who logged in during this request.
	 */
	async function findUser(sender: Sender) {
		const token = readSessionToken(sender.cookies);
		if (!token) return;
		const known = senders.get(sender.request);
		if (known?.token === token) return known.user;

		const cookie = sender.cookies
			.getAll()
			.map(({ name, value }) => `${name}=${encodeURIComponent(value)}`)
			.join('; ');
		const user = auth.api
			.getSession({ headers: new Headers({ cookie }), query: { disableRefresh: true } })
			.then(readUser);
		rememberSender(sender, user);
		return user;
	}

	async function getUser(sender: Sender): Promise<SignedInUser | undefined> {
		const user = await findUser(sender);
		if (!user) return;
		const { id, name, email, role, language, permissions } = user;
		return {
			id,
			name,
			email,
			language,
			role: permissions && role ? role : undefined,
			permissions: permissions ?? []
		};
	}

	/** Better Auth only limits the number of attempts for requests to its own endpoints. */
	async function send(
		{ request, getClientAddress }: RequestEvent,
		method: 'GET' | 'POST',
		path: string,
		{
			body,
			headers,
			cookie = request.headers.get('cookie') ?? ''
		}: { body?: object; headers?: Record<string, string>; cookie?: string }
	): Promise<Response> {
		return auth.handler(
			new Request(new URL(`/api/auth${path}`, options.origin), {
				method,
				headers: {
					...headers,
					'content-type': 'application/json',
					origin: new URL(options.origin).origin,
					cookie,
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

	/**
	 * The second step of signing in. Leaves out the session of someone who is signed in already, such as
	 * in another tab: Better Auth would check the code for them instead, without a limit.
	 */
	const sendSignInCode = (event: RequestEvent, code: string) =>
		send(event, 'POST', isAppCode(code) ? VERIFY_APP_CODE : VERIFY_BACKUP_CODE, {
			body: { code },
			cookie: withoutSession(event.request.headers.get('cookie') ?? '')
		});

	/** Passes on a new session if it is of someone who can use the admin panel, and ends it otherwise. */
	async function admitEditor(event: RequestEvent, response: Response): Promise<boolean> {
		const { token } = v.parse(signedIn, await response.json());
		const [editor] = await db
			.select({ language: user.language })
			.from(session)
			.innerJoin(user, eq(user.id, session.userId))
			.where(and(eq(session.token, token), canUseAdmin));
		if (!editor) {
			await db.delete(session).where(eq(session.token, token));
			return false;
		}
		setCookies(event.cookies, response.headers);
		if (isLanguage(editor.language)) setLanguage(event.cookies, editor.language);
		return true;
	}

	const isEditor = async (email: string) =>
		(await db.$count(user, and(eq(user.email, email.toLowerCase()), canUseAdmin))) > 0;

	return {
		/** False until the first admin signs up. */
		hasUsers: () => hasUsers(),

		/** Who is signed in. Doesn't renew the session, as that sets cookies and queries can't. */
		getUser,

		/** Who is logged in on the site, visitors included. */
		async getSiteUser(sender: Sender): Promise<SiteUser | undefined> {
			const user = await findUser(sender);
			if (!user) return;
			const { id, name, email, role, permissions } = user;
			if (!role || (role !== VISITOR_ROLE && !permissions)) return;
			return { id, name, email, role };
		},

		/** Extends the session of someone who is using the site or the admin panel. */
		async renewSession(event: RequestEvent): Promise<void> {
			const { headers, response } = await auth.api.getSession({
				headers: event.request.headers,
				returnHeaders: true
			});
			setCookies(event.cookies, headers);
			rememberSender(event, readUser(response));
		},

		/** Creates the first admin. Returns false if there is already a user. */
		createFirstAdmin(input: { name: string; email: string; password: string }): Promise<boolean> {
			return db.transaction(async (tx) => {
				// Two people signing up at the same moment take turns, so only one gets in.
				await tx.execute(sql`select pg_advisory_xact_lock(${FIRST_ADMIN_LOCK_ID})`);
				if (await hasUsers(tx)) return false;

				await createAccount(tx, options, input, ADMIN_ROLE);
				return true;
			});
		},

		async signIn(event: RequestEvent, credentials: Credentials): Promise<SignInResult> {
			const response = await post(event, '/sign-in/email', credentials);
			if (!response.ok) return readFailedSignIn(response);
			return (await needsCode(response)) ? 'code-required' : 'ok';
		},

		/** Signs someone in with a code, after `signIn` said that it is required. */
		async confirmSignIn(event: RequestEvent, code: string): Promise<ConfirmSignInResult> {
			const response = await sendSignInCode(event, code);
			if (!response.ok) return readFailedCode(response);
			setCookies(event.cookies, response.headers);
			return 'ok';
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
				return (await isEditor(credentials.email)) ? 'suspended' : 'wrong-credentials';
			}

			if (await needsCode(response)) {
				if (!(await isEditor(credentials.email))) return 'wrong-credentials';
				setCookies(event.cookies, response.headers);
				return 'code-required';
			}
			return (await admitEditor(event, response)) ? 'ok' : 'wrong-credentials';
		},

		/** Like `confirmSignIn`, after `signInEditor`. */
		async confirmSignInEditor(event: RequestEvent, code: string): Promise<ConfirmSignInResult> {
			const response = await sendSignInCode(event, code);
			if (!response.ok) return readFailedCode(response);
			// They may have lost their role since they entered the password.
			return (await admitEditor(event, response)) ? 'ok' : 'expired';
		},

		/** Whether a user needs a code to sign in. */
		async hasTwoFactor(userId: string): Promise<boolean> {
			const filter = and(eq(user.id, userId), eq(user.twoFactorEnabled, true));
			return (await db.$count(user, filter)) > 0;
		},

		/**
		 * Starts to turn on two-factor authentication for the signed-in user. Nothing changes until
		 * `confirmTwoFactor` gets a code, which shows that the app works. Starting again makes a new secret.
		 */
		async setUpTwoFactor(
			event: RequestEvent,
			password: string
		): Promise<TwoFactorSetup | 'already-on' | Exclude<ConfirmedChangeResult, 'ok'>> {
			const response = await post(event, '/two-factor/enable', { password, method: 'totp' });
			if (!response.ok) {
				if (await hasCode(response, 'TOTP_ALREADY_ENABLED')) return 'already-on';
				return readRefusedChange('Setting up two-factor authentication', response);
			}
			const { totpURI: uri, backupCodes } = v.parse(newTwoFactor, await response.json());
			return { uri, secret: new URL(uri).searchParams.get('secret') ?? '', backupCodes };
		},

		/**
		 * Turns it on, with a code from the app. Better Auth replaces the session then.
		 */
		async confirmTwoFactor(event: RequestEvent, code: string): Promise<ConfirmTwoFactorResult> {
			const response = await post(event, VERIFY_APP_CODE, { code });
			if (response.ok) return 'ok';
			const result = await readFailedCode(response);
			if (result === 'locked' || result === 'suspended') return 'expired';
			return result;
		},

		/** Turns it off for the signed-in user. Replaces the session, like `confirmTwoFactor`. */
		async turnOffTwoFactor(event: RequestEvent, password: string): Promise<ConfirmedChangeResult> {
			const response = await post(event, '/two-factor/disable', { password });
			return response.ok
				? 'ok'
				: readRefusedChange('Turning off two-factor authentication', response);
		},

		/** Makes new backup codes for the signed-in user. The old ones stop working. */
		async createBackupCodes(
			event: RequestEvent,
			password: string
		): Promise<{ backupCodes: string[] } | 'not-on' | Exclude<ConfirmedChangeResult, 'ok'>> {
			const response = await post(event, '/two-factor/generate-backup-codes', { password });
			if (response.ok) return v.parse(newBackupCodes, await response.json());
			if (await hasCode(response, 'TWO_FACTOR_NOT_ENABLED')) return 'not-on';
			return readRefusedChange('Making backup codes', response);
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

		/** Chooses the language of the admin panel for the signed-in user, on all of their devices. */
		async changeLanguage(
			{ cookies }: RequestEvent,
			userId: string,
			language: Language
		): Promise<void> {
			await db.update(user).set({ language }).where(eq(user.id, userId));
			setLanguage(cookies, language);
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
			return readRefusedChange('Confirming the email', response);
		},

		/** Changes the password of the signed-in user, and signs them out on other devices. */
		async changePassword(
			event: RequestEvent,
			input: { currentPassword: string; newPassword: string }
		): Promise<ConfirmedChangeResult> {
			const response = await post(event, '/change-password', input);
			if (!response.ok) return readRefusedChange('Changing the password', response);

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

const isSessionCookie = (name: string) => name.endsWith('cms.session_token');

/** Whether a request may come from someone who is logged in, without asking the database. */
export const hasSession = (cookies: Cookies): boolean =>
	cookies.getAll().some(({ name }) => isSessionCookie(name));

const readSessionToken = (cookies: Cookies): string | undefined =>
	cookies.getAll().find(({ name }) => isSessionCookie(name))?.value;

/** Whether what a request gets can depend on who sent it, such as while they log in. */
export const hasAuthCookie = (cookies: Cookies): boolean =>
	cookies.getAll().some(({ name }) => /^(__Secure-|__Host-)?cms\./.test(name));

/** Whether someone entered their password, but not yet the code. Only Better Auth knows if it still counts. */
export const isCodeRequired = (cookies: Cookies): boolean =>
	cookies.getAll().some(({ name }) => name.endsWith('cms.two_factor'));

/** The header without the cookie of a session. */
const withoutSession = (cookie: string): string =>
	cookie
		.split(';')
		.filter((part) => !isSessionCookie(part.split('=')[0]?.trim() ?? ''))
		.join(';');

const VERIFY_APP_CODE = '/two-factor/verify-totp';
const VERIFY_BACKUP_CODE = '/two-factor/verify-backup-code';

/** Backup codes are longer, and have letters. */
const isAppCode = (code: string) => /^\d{6}$/.test(code);

const needsCode = async (response: Response) => v.is(codeRequired, await response.clone().json());

async function readFailedSignIn(response: Response): Promise<SignInResult> {
	if (response.status === 429) return 'too-many-attempts';
	if (response.status === 401) return 'wrong-credentials';
	if (await hasCode(response, ACCOUNT_SUSPENDED)) return 'suspended';
	throw await failure('Sign-in', response);
}

/** Why a code to sign in, or to turn on two-factor authentication, was refused. */
async function readFailedCode(response: Response): Promise<Exclude<ConfirmSignInResult, 'ok'>> {
	if (await hasCode(response, 'ACCOUNT_TEMPORARILY_LOCKED')) return 'locked';
	if (response.status === 429) return 'too-many-attempts';
	if (await hasCode(response, 'INVALID_CODE', 'INVALID_BACKUP_CODE')) return 'wrong-code';
	if (await hasCode(response, ACCOUNT_SUSPENDED)) return 'suspended';
	const isExpired = await hasCode(
		response,
		'INVALID_TWO_FACTOR_COOKIE',
		'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE',
		// It was turned off in the meantime.
		'TOTP_NOT_ENABLED',
		'BACKUP_CODES_NOT_ENABLED'
	);
	if (isExpired) return 'expired';
	throw await failure('Checking a code', response);
}

async function readRefusedChange(
	action: string,
	response: Response
): Promise<Exclude<ConfirmedChangeResult, 'ok'>> {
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
