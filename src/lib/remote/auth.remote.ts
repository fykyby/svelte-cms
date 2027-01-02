import { invalid, redirect } from '@sveltejs/kit';
import * as v from 'valibot';
import { form, getRequestEvent, query } from '$app/server';
import { m } from '../paraglide/messages.js';
import {
	acceptInvitationSchema,
	changeEmailSchema,
	changeNameSchema,
	changePasswordSchema,
	confirmEmailSchema,
	forgotPasswordSchema,
	passwordSchema,
	resetPasswordSchema,
	signInCodeSchema,
	signInSchema,
	signUpSchema
} from '../core/credentials.js';
import { languageSchema } from '../core/language.js';
import { ADMIN_PATH, LOGIN_CODE_PATH, LOGIN_PATH, SIGN_UP_PATH } from '../core/paths.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireEditor } from '../server/guard.js';
import { setLanguage } from '../server/language.js';
import { isCodeRequired } from '../server/services/auth.js';

const TOO_MANY_ATTEMPTS = m.too_many_attempts_wait_a_minute_and;

/** The signed-in user. Sends everyone else to log in, or to sign up if there are no users yet. */
export const getCurrentUser = query(() => requireEditor());

/** Whether someone can use the admin panel. Sends nobody away, as the page for an error asks. */
export const canUseAdmin = query(async () => {
	try {
		const { auth } = await getServices();
		return !!(await auth.getUser(getRequestEvent()))?.role;
	} catch {
		// The database may be what is wrong.
		return false;
	}
});

/**
 * Sends visitors of the login and sign-up pages to the one they need, or to the admin panel if they can
 * use it. The page for a code is only for those who just entered their password.
 */
export const checkAuthPage = query(v.picklist(['login', 'code', 'sign-up']), async (page) => {
	const { auth } = await getServices();

	if (!(await auth.hasUsers())) {
		if (page !== 'sign-up') redirect(303, SIGN_UP_PATH);
	} else if ((await auth.getUser(getRequestEvent()))?.role) {
		redirect(303, ADMIN_PATH);
	} else if (
		page === 'sign-up' ||
		(page === 'code' && !isCodeRequired(getRequestEvent().cookies))
	) {
		redirect(303, LOGIN_PATH);
	}
});

/** Whether users can reset a password and change their email. */
export const canSendEmail = query(async () => (await getServices()).auth.canSendEmail);

/**
 * Sends visitors away from the pages to reset a password if the app can't send emails. Someone who is
 * logged in can use them too, as changing a password in the settings needs the old one.
 */
export const checkResetPage = query(async () => {
	const { auth } = await getServices();
	if (!auth.canSendEmail) redirect(303, LOGIN_PATH);
	if (!(await auth.hasUsers())) redirect(303, SIGN_UP_PATH);
});

/** Creates the first admin and signs them in. Does nothing once there is a user. */
export const signUp = form(signUpSchema, async ({ name, email, _password: password }) => {
	const { auth } = await getServices();

	const created = await orInvalid(auth.createFirstAdmin({ name, email, password }));
	if (!created) redirect(303, LOGIN_PATH);

	const result = await auth.signIn(getRequestEvent(), { email, password });
	redirect(303, result === 'ok' ? ADMIN_PATH : LOGIN_PATH);
});

/** Who an invitation is for. Undefined if its link doesn't work. Needs no login: the token is enough. */
export const getInvitation = query(v.string(), async (token) =>
	(await getServices()).users.findInvitation(token)
);

/** Creates the account of someone who was invited, and signs them in. */
export const acceptInvitation = form(
	acceptInvitationSchema,
	async ({ _token: token, name, _password: password }) => {
		const { auth, users } = await getServices();

		const accepted = await orInvalid(users.acceptInvitation({ token, name, password }));
		if (!accepted) invalid(m.this_link_has_expired_or_was_already());

		const result = await auth.signIn(getRequestEvent(), { email: accepted.email, password });
		redirect(303, result === 'ok' ? ADMIN_PATH : LOGIN_PATH);
	}
);

export const signIn = form(signInSchema, async ({ email, _password: password }) => {
	const { auth } = await getServices();
	const result = await auth.signInEditor(getRequestEvent(), { email, password });

	// Doesn't say which one is wrong, or that a visitor can't log in here: that would reveal who has an account.
	if (result === 'wrong-credentials') invalid(m.wrong_email_or_password());
	if (result === 'suspended') invalid(m.this_account_is_suspended());
	if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS());

	redirect(303, result === 'code-required' ? LOGIN_CODE_PATH : ADMIN_PATH);
});

/** The second step of `signIn`, for those with two-factor authentication. */
export const confirmSignIn = form(signInCodeSchema, async ({ _code: code }, issue) => {
	const { auth } = await getServices();
	const result = await auth.confirmSignInEditor(getRequestEvent(), code);

	if (result === 'wrong-code') invalid(issue._code(m.wrong_code()));
	if (result === 'expired') invalid(m.this_took_too_long_or_too_many());
	if (result === 'locked') invalid(m.too_many_wrong_codes_wait_15_minutes());
	if (result === 'suspended') invalid(m.this_account_is_suspended());
	if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS());

	redirect(303, ADMIN_PATH);
});

/** Emails a link to choose a new password. The answer is the same if there is no such account. */
export const requestPasswordReset = form(forgotPasswordSchema, async ({ email }) => {
	const { auth } = await getServices();
	if (!auth.canSendEmail) redirect(303, LOGIN_PATH);

	const result = await auth.requestPasswordReset(getRequestEvent(), email);
	if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS());
	return { email };
});

export const resetPassword = form(
	resetPasswordSchema,
	async ({ _token: token, _password: newPassword }) => {
		const { auth } = await getServices();
		const result = await auth.resetPassword(getRequestEvent(), { token, newPassword });

		if (result === 'invalid-token') invalid(m.this_link_has_expired_or_was_already());
		if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS());
		return { changed: true };
	}
);

export const changeName = form(changeNameSchema, async ({ name }) => {
	await requireEditor();
	await (await getServices()).auth.changeName(getRequestEvent(), name);
	await getCurrentUser().refresh();
	return { name };
});

/**
 * Chooses the language of the admin panel. The login pages have it too: without a user, only this
 * browser remembers it.
 */
export const changeLanguage = form(languageSchema, async ({ language }) => {
	const event = getRequestEvent();
	const { auth } = await getServices();
	const user = await auth.getUser(event);
	if (user?.role) await auth.changeLanguage(event, user.id, language);
	else setLanguage(event.cookies, language);
	return { language };
});

/** Emails a link to the new address. The email only changes with `confirmEmail`. */
export const changeEmail = form(changeEmailSchema, async ({ email }, issue) => {
	const user = await requireEditor();
	const { auth } = await getServices();

	if (!auth.canSendEmail) invalid(m.this_site_cant_send_emails_yet());
	if (email.toLowerCase() === user.email) invalid(issue.email(m.this_is_already_your_email()));

	const result = await auth.requestEmailChange(getRequestEvent(), email);
	if (result === 'taken') invalid(issue.email(m.another_user_has_this_email()));
	if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS());
	return { email };
});

/**
 * Needs no login, as the link may be opened on another device. The token says whose email it is, and
 * the password that it is them: the link may have gone to someone else.
 */
export const confirmEmail = form(
	confirmEmailSchema,
	async ({ _token: token, _password: password }, issue) => {
		const { auth } = await getServices();
		const result = await auth.confirmEmail(getRequestEvent(), { token, password });

		if (result === 'invalid-token') invalid(m.this_link_has_expired_or_was_already());
		if (result === 'wrong-password') invalid(issue._password(m.wrong_password()));
		if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS());
		return { confirmed: true };
	}
);

export const changePassword = form(
	changePasswordSchema,
	async ({ _currentPassword: currentPassword, _newPassword: newPassword }, issue) => {
		await requireEditor();

		const { auth } = await getServices();
		const result = await auth.changePassword(getRequestEvent(), { currentPassword, newPassword });

		if (result === 'wrong-password') invalid(issue._currentPassword(m.wrong_password()));
		if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS());
		return { changed: true };
	}
);

/** Whether the signed-in user needs a code to log in. */
export const hasTwoFactor = query(async () => {
	const { id } = await requireEditor();
	return (await getServices()).auth.hasTwoFactor(id);
});

/** Returns what the authenticator app needs. Nothing changes until `confirmTwoFactor`. */
export const setUpTwoFactor = form(passwordSchema, async ({ _password: password }, issue) => {
	await requireEditor();
	const result = await (await getServices()).auth.setUpTwoFactor(getRequestEvent(), password);

	if (result === 'wrong-password') invalid(issue._password(m.wrong_password()));
	if (result === 'already-on') invalid(m.two_factor_authentication_is_already_on());
	if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS());
	return result;
});

// These two replace the session, and the rest of the request still has the old one. So nothing can be
// refreshed here: send them with an empty `.updates()`, and refresh `hasTwoFactor` in the browser.

export const confirmTwoFactor = form(signInCodeSchema, async ({ _code: code }, issue) => {
	await requireEditor();
	const result = await (await getServices()).auth.confirmTwoFactor(getRequestEvent(), code);

	if (result === 'wrong-code') invalid(issue._code(m.wrong_code()));
	if (result === 'expired') invalid(m.this_no_longer_works_close_this_and());
	if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS());
	return { confirmed: true };
});

export const turnOffTwoFactor = form(passwordSchema, async ({ _password: password }, issue) => {
	await requireEditor();
	const result = await (await getServices()).auth.turnOffTwoFactor(getRequestEvent(), password);

	if (result === 'wrong-password') invalid(issue._password(m.wrong_password()));
	if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS());
	return { off: true };
});

/** Returns new backup codes, which are only shown this once. The old ones stop working. */
export const createBackupCodes = form(passwordSchema, async ({ _password: password }, issue) => {
	await requireEditor();
	const result = await (await getServices()).auth.createBackupCodes(getRequestEvent(), password);

	if (result === 'wrong-password') invalid(issue._password(m.wrong_password()));
	if (result === 'not-on') invalid(m.two_factor_authentication_is_off());
	if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS());
	return result;
});

export const signOut = form(async () => {
	const { auth } = await getServices();
	await auth.signOut(getRequestEvent());
	redirect(303, LOGIN_PATH);
});
