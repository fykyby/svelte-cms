import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { verifyJWT } from 'better-auth/crypto';
import { betterAuth } from 'better-auth/minimal';
import { twoFactor } from 'better-auth/plugins/two-factor';
import { eq } from 'drizzle-orm';
import { getLanguage, isLanguage, type Language } from '../core/language.js';
import { MIN_PASSWORD_LENGTH } from '../core/credentials.js';
import { CONFIRM_EMAIL_PATH, RESET_PASSWORD_PATH } from '../core/paths.js';
import { VISITOR_ROLE } from '../core/users.js';
import type { Database } from './db/index.js';
import * as schema from './db/schema.js';
import { confirmEmailEmail, passwordResetEmail } from './email/messages.js';
import type { EmailMessage, EmailSender } from './email/sender.js';
import { writeVisitorEmail, type VisitorOptions } from './visitors.js';

export interface AuthOptions {
	/** Signs the session cookies. Use at least 32 random characters. */
	secret: string;
	/** The address the app is served from, such as `https://example.com`. */
	origin: string;
	/**
	 * Sends invitations, and the links to reset a password and to confirm a new email: `smtp(…)`,
	 * `resend(…)`, or `logEmails()` during development. Without it, users can do neither, and admins
	 * pass on the links of invitations themselves.
	 */
	email?: EmailSender;
	/**
	 * Lets visitors have an account on the site, with the pages that the app makes for it. Needs `email`.
	 * Without it, only those who can use the admin panel have one, and `cms.auth` doesn't work.
	 */
	visitors?: VisitorOptions;
}

/** Tells Better Auth who is signing in, for its rate limit. Set by the CMS, never by the visitor. */
export const CLIENT_IP_HEADER = 'x-cms-client-ip';

/** Carries the password to confirm a new email, URI-encoded. In the address, it could be logged. */
export const CONFIRM_PASSWORD_HEADER = 'x-cms-confirm-password';

/** Why Better Auth refuses to log in someone whose account an admin suspended. */
export const ACCOUNT_SUSPENDED = 'ACCOUNT_SUSPENDED';

/**
 * For Better Auth, the link in the email is enough to change it. The CMS asks for the password too:
 * with a typo in the address, a stranger gets the link, and could then reset the password.
 */
const checkPasswordForNewEmail = createAuthMiddleware(async (ctx) => {
	if (ctx.path !== '/verify-email') return;

	const { internalAdapter, password, secret } = ctx.context;
	const token = await verifyJWT<{ userId?: string }>(String(ctx.query?.token), secret);
	const account = token?.userId && (await internalAdapter.findCredentialAccount(token.userId));
	if (!account || !account.password) throw new APIError('UNAUTHORIZED', { code: 'INVALID_TOKEN' });

	const given = decodeURIComponent(ctx.headers?.get(CONFIRM_PASSWORD_HEADER) ?? '');
	if (!(await password.verify({ hash: account.password, password: given }))) {
		throw new APIError('BAD_REQUEST', { code: 'INVALID_PASSWORD' });
	}
});

export function createAuth(
	db: Database,
	{ secret, origin, email, visitors }: AuthOptions,
	{ allowSignUp = false } = {}
) {
	/** Doesn't wait: when resetting a password, a slower answer would reveal who has an account. */
	const sendLink = (
		sender: EmailSender,
		write: (to: string, link: string) => EmailMessage,
		{ to, path, token }: { to: string; path: string; token: string }
	): Promise<void> => {
		const link = new URL(path, origin);
		link.searchParams.set('token', token);

		sender.send(write(to, link.href)).catch((error: unknown) => {
			console.error('The CMS could not send an email:', error);
		});
		return Promise.resolve();
	};

	/** Visitors get links to pages of the app, instead of the admin panel. */
	const findVisitorOptions = (user: object) =>
		'role' in user && user.role === VISITOR_ROLE ? visitors : undefined;

	/** What an editor chose for the admin panel, as the browser that asks for an email may not be theirs. */
	const findLanguage = (user: object): Language =>
		'language' in user && isLanguage(user.language) ? user.language : getLanguage();

	return betterAuth({
		baseURL: origin,
		secret,
		database: drizzleAdapter(db, { provider: 'pg', schema }),
		emailAndPassword: {
			enabled: true,
			// Only on while the CMS creates an account. Otherwise anyone could register.
			disableSignUp: !allowSignUp,
			autoSignIn: false,
			minPasswordLength: MIN_PASSWORD_LENGTH,
			revokeSessionsOnPasswordReset: true,
			sendResetPassword:
				email &&
				(({ user, token }) => {
					const site = findVisitorOptions(user);
					return sendLink(
						email,
						site
							? writeVisitorEmail(site, 'resetPassword')
							: (to, link) => passwordResetEmail(to, link, findLanguage(user)),
						{ to: user.email, path: site?.resetPasswordPath ?? RESET_PASSWORD_PATH, token }
					);
				})
		},
		emailVerification: {
			// Only used for a new email, which is the one in `user` here. Signing up doesn't send it.
			sendVerificationEmail:
				email &&
				(({ user, token }) => {
					const site = findVisitorOptions(user);
					return sendLink(
						email,
						site
							? writeVisitorEmail(site, 'confirmEmail')
							: (to, link) => confirmEmailEmail(to, link, findLanguage(user)),
						{ to: user.email, path: site?.confirmEmailPath ?? CONFIRM_EMAIL_PATH, token }
					);
				})
		},
		user: {
			changeEmail: { enabled: !!email },
			// Without a role, a user can't use the admin panel. `input: false` keeps them from choosing it.
			additionalFields: {
				role: { type: 'string', input: false, required: false },
				suspended: { type: 'boolean', input: false, required: true, defaultValue: false },
				// Of the admin panel. Without one, it is that of the browser.
				language: { type: 'string', input: false, required: false }
			}
		},
		databaseHooks: {
			session: {
				create: {
					// Runs once the password was right, so it doesn't tell strangers who has an account.
					before: async ({ userId }) => {
						const [found] = await db
							.select({ suspended: schema.user.suspended })
							.from(schema.user)
							.where(eq(schema.user.id, userId));
						if (found?.suspended) throw new APIError('FORBIDDEN', { code: ACCOUNT_SUSPENDED });
					}
				}
			}
		},
		hooks: { before: checkPasswordForNewEmail },
		// Codes from an authenticator app, for those who turn it on. The name is what the app shows.
		// Without codes by email: whoever can read those can also reset the password.
		plugins: [twoFactor({ issuer: new URL(origin).hostname })],
		rateLimit: {
			enabled: true,
			// All of them check a password or a code.
			customRules: {
				'/sign-in/email': { window: 60, max: 10 },
				'/verify-email': { window: 60, max: 10 },
				'/two-factor/*': { window: 60, max: 10 }
			}
		},
		advanced: {
			cookiePrefix: 'cms',
			ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
			// Gets a session and its user with one query, which every page needs for who is logged in.
			database: { joins: true }
		}
	});
}
