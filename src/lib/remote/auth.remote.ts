import { invalid, redirect } from '@sveltejs/kit';
import * as v from 'valibot';
import { form, getRequestEvent, query } from '$app/server';
import {
	changeEmailSchema,
	changeNameSchema,
	changePasswordSchema,
	confirmEmailSchema,
	forgotPasswordSchema,
	resetPasswordSchema,
	signInSchema,
	signUpSchema
} from '../core/credentials.js';
import { ADMIN_PATH, LOGIN_PATH, SIGN_UP_PATH } from '../core/paths.js';
import { getServices } from '../server/context.js';
import { requireAdmin } from '../server/guard.js';

const TOO_MANY_ATTEMPTS = 'Too many attempts. Wait a minute and try again.';

/** The signed-in admin. Sends everyone else to log in, or to sign up if there are no users yet. */
export const getAdmin = query(() => requireAdmin());

/** Sends visitors of the login and sign-up pages to the one they need, or to the admin panel. */
export const checkAuthPage = query(v.picklist(['login', 'sign-up']), async (page) => {
	const { auth } = await getServices();

	if (!(await auth.hasUsers())) {
		if (page !== 'sign-up') redirect(303, SIGN_UP_PATH);
	} else if (await auth.getAdmin(getRequestEvent().request.headers)) {
		redirect(303, ADMIN_PATH);
	} else if (page !== 'login') {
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

	if (!(await auth.createFirstAdmin({ name, email, password }))) redirect(303, LOGIN_PATH);

	const result = await auth.signIn(getRequestEvent(), { email, password });
	redirect(303, result === 'ok' ? ADMIN_PATH : LOGIN_PATH);
});

export const signIn = form(signInSchema, async ({ email, _password: password }) => {
	const { auth } = await getServices();
	const result = await auth.signIn(getRequestEvent(), { email, password });

	// Doesn't say which one is wrong, as that would reveal who has an account.
	if (result === 'wrong-credentials') invalid('Wrong email or password');
	if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS);

	redirect(303, ADMIN_PATH);
});

/** Emails a link to choose a new password. The answer is the same if there is no such account. */
export const requestPasswordReset = form(forgotPasswordSchema, async ({ email }) => {
	const { auth } = await getServices();
	if (!auth.canSendEmail) redirect(303, LOGIN_PATH);

	const result = await auth.requestPasswordReset(getRequestEvent(), email);
	if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS);
	return { email };
});

export const resetPassword = form(
	resetPasswordSchema,
	async ({ _token: token, _password: newPassword }) => {
		const { auth } = await getServices();
		const result = await auth.resetPassword(getRequestEvent(), { token, newPassword });

		if (result === 'invalid-token') invalid('This link has expired or was already used');
		if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS);
		return { changed: true };
	}
);

export const changeName = form(changeNameSchema, async ({ name }) => {
	await requireAdmin();
	await (await getServices()).auth.changeName(getRequestEvent(), name);
	await getAdmin().refresh();
	return { name };
});

/** Emails a link to the new address. The email only changes with `confirmEmail`. */
export const changeEmail = form(changeEmailSchema, async ({ email }, issue) => {
	const admin = await requireAdmin();
	const { auth } = await getServices();

	if (!auth.canSendEmail) invalid("This site can't send emails yet");
	if (email.toLowerCase() === admin.email) invalid(issue.email('This is already your email'));

	const result = await auth.requestEmailChange(getRequestEvent(), email);
	if (result === 'taken') invalid(issue.email('Another user has this email'));
	if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS);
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

		if (result === 'invalid-token') invalid('This link has expired or was already used');
		if (result === 'wrong-password') invalid(issue._password('Wrong password'));
		if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS);
		return { confirmed: true };
	}
);

export const changePassword = form(
	changePasswordSchema,
	async ({ _currentPassword: currentPassword, _newPassword: newPassword }, issue) => {
		await requireAdmin();

		const { auth } = await getServices();
		const result = await auth.changePassword(getRequestEvent(), { currentPassword, newPassword });

		if (result === 'wrong-password') invalid(issue._currentPassword('Wrong password'));
		if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS);
		return { changed: true };
	}
);

export const signOut = form(async () => {
	const { auth } = await getServices();
	await auth.signOut(getRequestEvent());
	redirect(303, LOGIN_PATH);
});
