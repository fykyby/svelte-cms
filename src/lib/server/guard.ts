import { redirect } from '@sveltejs/kit';
import { getRequestEvent } from '$app/server';
import { LOGIN_PATH, SIGN_UP_PATH } from '../core/paths.js';
import { getServices } from './context.js';
import type { Admin } from './services/auth.js';

/**
 * Call this first in every admin query and form. Sends anyone who isn't logged in to log in, or to
 * sign up if there are no users yet.
 */
export async function requireAdmin(): Promise<Admin> {
	const { auth } = await getServices();
	const admin = await auth.getAdmin(getRequestEvent().request.headers);

	if (!admin) redirect(303, (await auth.hasUsers()) ? LOGIN_PATH : SIGN_UP_PATH);
	return admin;
}
