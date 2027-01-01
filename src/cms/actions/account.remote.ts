import { invalid, redirect } from '@sveltejs/kit';
import * as v from 'valibot';
import { form, getRequestEvent, query } from '$app/server';
import { cms } from '#lib/server/index.ts';

const TOO_MANY_ATTEMPTS = 'Too many attempts. Wait a while and try again.';
const WRONG_LINK = 'This link has expired or was already used';
const WEAK_PASSWORD = 'Use 9 to 128 characters';

const name = v.pipe(
	v.string('Enter your name'),
	v.trim(),
	v.nonEmpty('Enter your name'),
	v.maxLength(100, 'This is too long')
);
const email = v.pipe(
	v.string('Enter your email address'),
	v.trim(),
	v.nonEmpty('Enter your email address'),
	v.email('Enter a valid email address')
);
// The underscore in the names of these fields tells SvelteKit not to send them back.
const password = v.pipe(v.string('Enter your password'), v.nonEmpty('Enter your password'));
const newPassword = v.pipe(v.string('Choose a password'), v.nonEmpty('Choose a password'));

/** Who is logged in. Sends everyone else to log in. */
export const getAccount = query(() => cms.auth.requireUser('/account'));

/** Who is logged in, if anyone is. */
export const getVisitor = query(async () => (await cms.auth.getUser()) ?? null);

/** Emails a link to create an account. The answer is the same if there already is one. */
export const signUp = form(v.object({ email }), async ({ email }) => {
	if ((await cms.auth.signUp({ email })) !== 'ok') invalid(TOO_MANY_ATTEMPTS);
	return { email };
});

/** Whose link it is. Undefined if it doesn't work. */
export const getSignUp = query(v.string(), (token) => cms.auth.findSignUp(token));

export const createAccount = form(
	v.object({ _token: v.string(), name, _password: newPassword }),
	async ({ _token: token, name, _password: password }, issue) => {
		const result = await cms.auth.createAccount({ token, name, password });
		if (result === 'invalid-token') invalid(WRONG_LINK);
		if (result === 'weak-password') invalid(issue._password(WEAK_PASSWORD));
		redirect(303, '/account');
	}
);

export const logIn = form(
	v.object({ email, _password: password }),
	async ({ email, _password: password }) => {
		const result = await cms.auth.signIn({ email, password });
		// Doesn't say which one is wrong, as that would reveal who has an account.
		if (result === 'wrong-credentials') invalid('Wrong email or password');
		if (result === 'suspended') invalid('This account is suspended');
		// Only editors have it, as the showcase has no form to turn it on. The admin panel logs them in here too.
		if (result === 'code-required') {
			invalid('This account needs a code from an app. Log in to the admin panel instead.');
		}
		if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS);
		redirect(303, cms.auth.readNext(getRequestEvent().url.searchParams.get('next'), '/account'));
	}
);

export const logOut = form(async () => {
	await cms.auth.signOut();
	redirect(303, '/');
});

/** Emails a link to choose a new password. The answer is the same if there is no such account. */
export const forgotPassword = form(v.object({ email }), async ({ email }) => {
	if ((await cms.auth.requestPasswordReset({ email })) !== 'ok') invalid(TOO_MANY_ATTEMPTS);
	return { email };
});

export const resetPassword = form(
	v.object({ _token: v.string(), _password: newPassword }),
	async ({ _token: token, _password: password }, issue) => {
		const result = await cms.auth.resetPassword({ token, password });
		if (result === 'invalid-token') invalid(WRONG_LINK);
		if (result === 'weak-password') invalid(issue._password(WEAK_PASSWORD));
		if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS);
		return { changed: true };
	}
);

export const changeName = form(v.object({ name }), async ({ name }) => {
	await cms.auth.changeName({ name });
	await Promise.all([getAccount().refresh(), getVisitor().refresh()]);
	return { changed: true };
});

/** Emails a link to the new address, which only counts once that is used. */
export const changeEmail = form(v.object({ email }), async ({ email }, issue) => {
	const result = await cms.auth.changeEmail({ email });
	if (result === 'unchanged') invalid(issue.email('This is already your email'));
	if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS);
	return { email };
});

export const confirmEmail = form(
	v.object({ _token: v.string(), _password: password }),
	async ({ _token: token, _password: password }, issue) => {
		const result = await cms.auth.confirmEmail({ token, password });
		if (result === 'invalid-token') invalid(WRONG_LINK);
		if (result === 'wrong-password') invalid(issue._password('Wrong password'));
		if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS);
		return { confirmed: true };
	}
);

export const changePassword = form(
	v.object({ _currentPassword: password, _newPassword: newPassword }),
	async ({ _currentPassword: currentPassword, _newPassword: newPassword }, issue) => {
		const result = await cms.auth.changePassword({ currentPassword, newPassword });
		if (result === 'wrong-password') invalid(issue._currentPassword('Wrong password'));
		if (result === 'weak-password') invalid(issue._newPassword(WEAK_PASSWORD));
		if (result === 'too-many-attempts') invalid(TOO_MANY_ATTEMPTS);
		return { changed: true };
	}
);
