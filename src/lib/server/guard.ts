import { error, redirect } from '@sveltejs/kit';
import { getRequestEvent } from '$app/server';
import { withNext } from '../core/next-path.js';
import { LOGIN_PATH, SIGN_UP_PATH } from '../core/paths.js';
import { VISITOR_ROLE, type CmsUser } from '../core/users.js';
import { getServices } from './context.js';

/**
 * Call this or `requireAdmin` first in every admin query and form. Lets in editors and admins, as being
 * logged in isn't enough. Sends anyone who isn't to log in, or to sign up if there are no users yet.
 */
export async function requireEditor(): Promise<CmsUser> {
	const { auth } = await getServices();
	const user = await auth.getUser(getRequestEvent().request.headers);

	if (!user) redirect(303, (await auth.hasUsers()) ? LOGIN_PATH : SIGN_UP_PATH);
	const { role } = user;
	if (!role) error(403, "Your account can't use the admin panel");
	return { ...user, role };
}

/** For what the browser does by itself in the background: anyone else gets an error, not another page. */
export async function findEditor(): Promise<CmsUser> {
	const user = await (await getServices()).auth.getUser(getRequestEvent().request.headers);
	if (!user?.role) error(401, 'Log in first');
	return { ...user, role: user.role };
}

/**
 * Where someone has to log in to see a page that is only for visitors with an account, which leads
 * back to `next`. Undefined if they are logged in. Editors can see it too.
 */
export async function findLogin(path: string, next: string): Promise<string | undefined> {
	const { auth, visitors } = await getServices();
	// Otherwise nobody could log in. Only the path of a page that needs it leads here.
	if (path === visitors.options?.signInPath) return;
	const user = await auth.getSiteUser(getRequestEvent().cookies);
	// Visitors who logged in before the app turned accounts off don't count.
	if (user && (visitors.options || user.role !== VISITOR_ROLE)) return;
	if (!visitors.options)
		error(403, "This page is only for visitors who are logged in, which this site doesn't have");
	return withNext(visitors.options.signInPath, next);
}

/** For what editors can't do: managing the users and the site settings. */
export async function requireAdmin(): Promise<CmsUser> {
	const user = await requireEditor();
	if (user.role !== 'admin') error(403, 'Only admins can do this');
	return user;
}
