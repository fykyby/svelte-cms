import { invalid, redirect } from '@sveltejs/kit';
import * as v from 'valibot';
import { form, getRequestEvent, query } from '$app/server';
import { signInSchema, signUpSchema } from '../core/credentials.js';
import { ADMIN_PATH } from '../core/paths.js';
import { getServices } from '../server/context.js';

const LOGIN_PATH = `${ADMIN_PATH}/login`;
const SIGN_UP_PATH = `${ADMIN_PATH}/sign-up`;

/** The signed-in admin. Sends everyone else to log in, or to sign up if there are no users yet. */
export const getAdmin = query(async () => {
	const { auth } = await getServices();
	const admin = await auth.getAdmin(getRequestEvent().request.headers);

	if (!admin) redirect(303, (await auth.hasUsers()) ? LOGIN_PATH : SIGN_UP_PATH);
	return admin;
});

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
	if (result === 'too-many-attempts') invalid('Too many attempts. Wait a minute and try again.');

	redirect(303, ADMIN_PATH);
});

export const signOut = form(async () => {
	const { auth } = await getServices();
	await auth.signOut(getRequestEvent());
	redirect(303, LOGIN_PATH);
});
