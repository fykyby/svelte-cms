import { error, redirect } from '@sveltejs/kit';
import { getRequestEvent } from '$app/server';
import { m } from '../paraglide/messages.js';
import { withNext } from '../core/next-path.js';
import { LOGIN_PATH, SIGN_UP_PATH } from '../core/paths.js';
import {
	can,
	canUseItems,
	type Action,
	type GuardedCollection,
	type Permission
} from '../core/permissions.js';
import { ADMIN_ROLE, VISITOR_ROLE, type AdminUser } from '../core/users.js';
import { getServices } from './context.js';

/**
 * Call this or one of those below first in every admin query and form. Lets in everyone who can use the
 * admin panel, whatever their role allows, so it is only for what all of them can see. Sends everyone
 * else to log in, or to sign up if there are no users yet. Visitors with an account too, as if they
 * weren't logged in.
 */
export async function requireEditor(): Promise<AdminUser> {
	const { auth } = await getServices();
	const user = await auth.getUser(getRequestEvent());

	if (!user?.role) redirect(303, (await auth.hasUsers()) ? LOGIN_PATH : SIGN_UP_PATH);
	return { ...user, role: user.role };
}

/** For what the browser does by itself in the background: anyone else gets an error, not another page. */
export async function findEditor(): Promise<AdminUser> {
	const user = await (await getServices()).auth.getUser(getRequestEvent());
	if (!user?.role) error(401, m.log_in_first());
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
	const user = await auth.getSiteUser(getRequestEvent());
	// Visitors who logged in before the app turned accounts off don't count.
	if (user && (visitors.options || user.role !== VISITOR_ROLE)) return;
	if (!visitors.options)
		error(403, "This page is only for visitors who are logged in, which this site doesn't have");
	return withNext(visitors.options.signInPath, next);
}

const refuse = () => error(403, m.your_role_doesnt_allow_this());

/** For what only some roles allow. Any of the permissions is enough. */
export async function requirePermission(...permissions: Permission[]): Promise<AdminUser> {
	const user = await requireEditor();
	if (!permissions.some((permission) => can(user, permission))) refuse();
	return user;
}

/** Like `requirePermission`, for the items of a collection. */
export async function requireCollection(name: string, action: Action): Promise<AdminUser> {
	const user = await requireEditor();
	const { items } = await getServices();
	if (!canUseItems(user, items.getGuarded(name), action)) refuse();
	return user;
}

/** Like `requireCollection`, for items by their ids. Those that don't exist are left to the service. */
export async function requireItems(ids: string[], action: Action): Promise<AdminUser> {
	const user = await requireEditor();
	if (user.role === ADMIN_ROLE) return user;
	const collections = await (await getServices()).items.findGuarded(ids);
	if (!collections.every((collection) => canUseItems(user, collection, action))) refuse();
	return user;
}

/**
 * For changing files of the media library or asking about them, by their ids. Nothing can be done with
 * private ones without the permission to see them.
 */
export async function requireMedia(
	ids: string[],
	...permissions: Permission[]
): Promise<AdminUser> {
	const user = await (permissions.length ? requirePermission(...permissions) : requireEditor());
	if (can(user, 'private-media.view')) return user;
	if (await (await getServices()).media.hasPrivate(ids)) refuse();
	return user;
}

/** Says of which collections someone can see the items, for lists that have those of several. */
export const seesItems = (user: AdminUser) => (collection: GuardedCollection) =>
	canUseItems(user, collection, 'view');

/** For managing users and roles, which no other role can allow. */
export async function requireAdmin(): Promise<AdminUser> {
	const user = await requireEditor();
	if (user.role !== ADMIN_ROLE) error(403, m.only_admins_can_do_this());
	return user;
}
