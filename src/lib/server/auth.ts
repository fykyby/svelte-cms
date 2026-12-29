import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { betterAuth } from 'better-auth/minimal';
import { MIN_PASSWORD_LENGTH } from '../core/credentials.js';
import { CONFIRM_EMAIL_PATH, RESET_PASSWORD_PATH } from '../core/paths.js';
import type { Database } from './db/index.js';
import * as schema from './db/schema.js';
import { confirmEmailEmail, passwordResetEmail } from './email/messages.js';
import type { EmailMessage, EmailSender } from './email/sender.js';

export interface AuthOptions {
	/** Signs the session cookies. Use at least 32 random characters. */
	secret: string;
	/** The address the app is served from, such as `https://example.com`. */
	origin: string;
	/**
	 * Sends the links to reset a password and to confirm a new email: `smtp(…)`, `resend(…)`, or
	 * `logEmails()` during development. Without it, users can do neither.
	 */
	email?: EmailSender;
}

/** Tells Better Auth who is signing in, for its rate limit. Set by the CMS, never by the visitor. */
export const CLIENT_IP_HEADER = 'x-cms-client-ip';

/** Better Auth changes the email of anyone with a session. The CMS asks for the password too. */
const checkPasswordForNewEmail = createAuthMiddleware(async (ctx) => {
	if (ctx.path !== '/change-email') return;

	const session = await getSessionFromCtx(ctx);
	if (!session) throw new APIError('UNAUTHORIZED');

	const { internalAdapter, password } = ctx.context;
	const body = ctx.body as { password?: unknown } | undefined;
	const account = await internalAdapter.findCredentialAccount(session.user.id);
	const isCorrect =
		!!account?.password &&
		(await password.verify({ hash: account.password, password: String(body?.password) }));

	if (!isCorrect) throw new APIError('BAD_REQUEST', { code: 'INVALID_PASSWORD' });
});

export function createAuth(
	db: Database,
	{ secret, origin, email }: AuthOptions,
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

	return betterAuth({
		baseURL: origin,
		secret,
		database: drizzleAdapter(db, { provider: 'pg', schema }),
		emailAndPassword: {
			enabled: true,
			// Only on while the first admin is created. Otherwise anyone could register.
			disableSignUp: !allowSignUp,
			autoSignIn: false,
			minPasswordLength: MIN_PASSWORD_LENGTH,
			revokeSessionsOnPasswordReset: true,
			sendResetPassword:
				email &&
				(({ user, token }) =>
					sendLink(email, passwordResetEmail, { to: user.email, path: RESET_PASSWORD_PATH, token }))
		},
		emailVerification: {
			// Only used for a new email, which is the one in `user` here. Signing up doesn't send it.
			sendVerificationEmail:
				email &&
				(({ user, token }) =>
					sendLink(email, confirmEmailEmail, { to: user.email, path: CONFIRM_EMAIL_PATH, token }))
		},
		user: { changeEmail: { enabled: !!email } },
		hooks: { before: checkPasswordForNewEmail },
		rateLimit: { enabled: true, customRules: { '/sign-in/email': { window: 60, max: 10 } } },
		advanced: { cookiePrefix: 'cms', ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] } }
	});
}
