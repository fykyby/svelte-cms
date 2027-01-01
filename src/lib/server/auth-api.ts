import { redirect } from '@sveltejs/kit';
import * as v from 'valibot';
import { getRequestEvent } from '$app/server';
import { emailSchema, newPassword, type TwoFactorSetup } from '../core/credentials.js';
import { readNext, withNext } from '../core/next-path.js';
import type { SiteUser } from '../core/users.js';
import { getServices } from './context.js';
import type { VisitorOptions } from './visitors.js';

type TooMany = 'too-many-attempts';
type WeakPassword = 'weak-password';

/**
 * The accounts of visitors, to use in the app's own remote functions. Better Auth does the work, but
 * none of its endpoints can be reached from outside: visitors can only do what the app has a form for.
 * Those who can use the admin panel can use the same forms.
 *
 * What visitors can get wrong is returned, so that the app says it in its own words. Passwords are
 * `weak-password` with fewer than 9 or more than 128 characters.
 */
export interface VisitorAuthApi {
	/** Who is logged in. Undefined if nobody is, or visitors can't have accounts. */
	getUser(): Promise<SiteUser | undefined>;
	/**
	 * Who is logged in. Sends everyone else to the `signInPath`, which gets the path to go to after that
	 * as `?next=…`. Start each remote function with it that is only for them: hiding a page doesn't
	 * protect its functions. A page whose queries need it should also be `loginRequired` in its
	 * settings, which leads to the login before they run: SvelteKit keeps a page that a query sent someone
	 * away from in the browser's history, where it fails.
	 */
	requireUser(next?: string): Promise<SiteUser>;
	/**
	 * Emails a link to create an account. The answer is the same if there already is one, which that
	 * email says instead, so that nobody can find out who has an account here.
	 */
	signUp(input: { email: string }): Promise<'ok' | TooMany>;
	/** Whose link it is, from `?token=…`. Undefined if it doesn't work, or no longer. */
	findSignUp(token: string): Promise<{ email: string } | undefined>;
	/** Creates the account with the link from the email, and logs them in. */
	createAccount(input: {
		token: string;
		name: string;
		password: string;
	}): Promise<'ok' | 'invalid-token' | WeakPassword>;
	/**
	 * Doesn't say whether the email or the password is wrong. `suspended` means that both are right, but
	 * an admin suspended the account. So does `code-required`, for those who turned on two-factor
	 * authentication: they aren't logged in until `confirmSignIn`. Editors can have it in the admin panel
	 * and log in here too, so handle it even if the app has no form to turn it on. Browsers keep what queries answered before.
	 * SvelteKit asks for all of it again after a form that redirects, unless it is sent with `.updates()`
	 * or refreshes queries itself, so do neither here.
	 */
	signIn(input: {
		email: string;
		password: string;
	}): Promise<'ok' | 'code-required' | 'wrong-credentials' | 'suspended' | TooMany>;
	/**
	 * The second step of `signIn`, with a code from their authenticator app or a backup code. Like there,
	 * redirect after it. `expired` means that they have to enter their password again, after 10 minutes or
	 * 5 wrong codes. After 10 wrong codes in a row, the account is `locked` for 15 minutes.
	 */
	confirmSignIn(input: {
		code: string;
	}): Promise<'ok' | 'wrong-code' | 'expired' | 'locked' | 'suspended' | TooMany>;
	/**
	 * Load the next page anew, so that nothing of the account stays in the browser: leave out SvelteKit's
	 * script, with `<form method={logOut.method} action={logOut.action}>` instead of `<form {...logOut}>`.
	 */
	signOut(): Promise<void>;
	/** Emails a link to choose a new password. The answer is the same if there is no such account. */
	requestPasswordReset(input: { email: string }): Promise<'ok' | TooMany>;
	/** Sets a new password with the link from the email, and logs them out everywhere. */
	resetPassword(input: {
		token: string;
		password: string;
	}): Promise<'ok' | 'invalid-token' | WeakPassword | TooMany>;
	/** Changes the name of who is logged in. */
	changeName(input: { name: string }): Promise<void>;
	/**
	 * Emails a link to the new address. It only changes with `confirmEmail`. The answer is the same if
	 * someone else has the address, but then nothing is sent. `unchanged` if it is theirs already.
	 */
	changeEmail(input: { email: string }): Promise<'ok' | 'unchanged' | TooMany>;
	/**
	 * Changes the email with the link that went to it. Needs the password, as a stranger gets the link
	 * if there is a typo in the address, but nobody has to be logged in.
	 */
	confirmEmail(input: {
		token: string;
		password: string;
	}): Promise<'ok' | 'invalid-token' | 'wrong-password' | TooMany>;
	/** Changes the password of who is logged in, and logs them out on other devices. */
	changePassword(input: {
		currentPassword: string;
		newPassword: string;
	}): Promise<'ok' | 'wrong-password' | WeakPassword | TooMany>;
	/** Whether who is logged in needs a code from an authenticator app to log in. */
	hasTwoFactor(): Promise<boolean>;
	/**
	 * Starts to turn on two-factor authentication. Show the `uri` as a QR code, and the `secret` for those
	 * who can't scan it. Nothing changes until `confirmTwoFactor`. Show the `backupCodes` after that, as
	 * they can't be read again.
	 */
	setUpTwoFactor(input: {
		password: string;
	}): Promise<TwoFactorSetup | 'wrong-password' | 'already-on' | TooMany>;
	/** Turns it on with a code from the app. `expired` means that `setUpTwoFactor` has to come first. */
	confirmTwoFactor(input: { code: string }): Promise<'ok' | 'wrong-code' | 'expired' | TooMany>;
	/** Turns it off. Admins can do that for them too, if they lose their phone and their backup codes. */
	turnOffTwoFactor(input: { password: string }): Promise<'ok' | 'wrong-password' | TooMany>;
	/** Makes new backup codes. The old ones stop working. */
	createBackupCodes(input: {
		password: string;
	}): Promise<{ backupCodes: string[] } | 'wrong-password' | 'not-on' | TooMany>;
	/** Where to go after logging in, from `?next=…`. The fallback if that leads to another site. */
	readNext(value: unknown, fallback?: string): string;
}

/** For each address that an email goes to, and each visitor who asks for them. */
const EMAILS_PER_ADDRESS = { max: 3, minutes: 60 };
const EMAILS_PER_VISITOR = { max: 10, minutes: 60 };

/** The services, unless visitors can't have accounts. */
async function open() {
	const services = await getServices();
	const site: VisitorOptions | undefined = services.visitors.options;
	if (!site) throw new Error('cms.auth: pass `visitors` to `createCms` first');
	return { ...services, site };
}

/** Apps often show a code with a space in the middle. */
const withoutSpaces = (code: string) => code.replace(/\s/g, '');

const isWeak = (password: string) => !v.is(newPassword, password);

async function getUser(): Promise<SiteUser | undefined> {
	const { auth, visitors } = await getServices();
	// So that a form can be for everyone, and remember who sent it if that is known.
	return visitors.options && auth.getSiteUser(getRequestEvent().cookies);
}

async function requireUser(next?: string): Promise<SiteUser> {
	const { site } = await open();
	const user = await getUser();
	if (!user) redirect(303, withNext(site.signInPath, next));
	return user;
}

export const visitorAuth: VisitorAuthApi = {
	getUser,
	requireUser,

	async signUp({ email }) {
		const { limiter, visitors } = await open();
		const address = v.parse(emailSchema, email).toLowerCase();
		const visitor = getRequestEvent().getClientAddress();
		if (
			!limiter.allow(`sign-up by ${visitor}`, EMAILS_PER_VISITOR) ||
			!limiter.allow(`sign-up for ${address}`, EMAILS_PER_ADDRESS)
		) {
			return 'too-many-attempts';
		}
		await visitors.signUp(address);
		return 'ok';
	},

	findSignUp: async (token) => (await open()).visitors.findSignUp(token),

	async createAccount({ token, name, password }) {
		const { auth, visitors } = await open();
		if (isWeak(password)) return 'weak-password';
		const created = await visitors.createAccount({ token, name, password });
		if (!created) return 'invalid-token';
		// After too many attempts to log in, they have to do that themselves in a minute.
		await auth.signIn(getRequestEvent(), { email: created.email, password });
		return 'ok';
	},

	signIn: async (credentials) => (await open()).auth.signIn(getRequestEvent(), credentials),

	confirmSignIn: async ({ code }) =>
		(await open()).auth.confirmSignIn(getRequestEvent(), withoutSpaces(code)),

	signOut: async () => (await open()).auth.signOut(getRequestEvent()),

	requestPasswordReset: async ({ email }) =>
		(await open()).auth.requestPasswordReset(getRequestEvent(), email),

	async resetPassword({ token, password }) {
		const { auth } = await open();
		if (isWeak(password)) return 'weak-password';
		return auth.resetPassword(getRequestEvent(), { token, newPassword: password });
	},

	async changeName({ name }) {
		const { auth } = await open();
		await requireUser();
		await auth.changeName(getRequestEvent(), name);
	},

	async changeEmail({ email }) {
		const { auth } = await open();
		const user = await requireUser();
		const address = v.parse(emailSchema, email).toLowerCase();
		if (address === user.email) return 'unchanged';
		const result = await auth.requestEmailChange(getRequestEvent(), address);
		return result === 'taken' ? 'ok' : result;
	},

	confirmEmail: async (input) => (await open()).auth.confirmEmail(getRequestEvent(), input),

	async changePassword(input) {
		const { auth } = await open();
		await requireUser();
		if (isWeak(input.newPassword)) return 'weak-password';
		return auth.changePassword(getRequestEvent(), input);
	},

	async hasTwoFactor() {
		const { auth } = await open();
		return auth.hasTwoFactor((await requireUser()).id);
	},

	async setUpTwoFactor({ password }) {
		const { auth } = await open();
		await requireUser();
		return auth.setUpTwoFactor(getRequestEvent(), password);
	},

	async confirmTwoFactor({ code }) {
		const { auth } = await open();
		await requireUser();
		return auth.confirmTwoFactor(getRequestEvent(), withoutSpaces(code));
	},

	async turnOffTwoFactor({ password }) {
		const { auth } = await open();
		await requireUser();
		return auth.turnOffTwoFactor(getRequestEvent(), password);
	},

	async createBackupCodes({ password }) {
		const { auth } = await open();
		await requireUser();
		return auth.createBackupCodes(getRequestEvent(), password);
	},

	readNext
};
