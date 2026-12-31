import type { RequestEvent } from '@sveltejs/kit';
import { GOOGLE_CALLBACK_PATH, SITE_SETTINGS_PATH } from '../../core/paths.js';
import { LOGIN_COOKIE, LOGIN_COOKIE_PATH } from './login-cookie.js';
import type { Services } from '../cms.js';

export const isGoogleCallback = (url: URL): boolean => url.pathname === GOOGLE_CALLBACK_PATH;

/** Where Google sends an admin back to. The site settings then say how it went. */
export async function serveGoogleCallback(
	{ request, url, cookies }: RequestEvent,
	{ auth, searchConnection }: Pick<Services, 'auth' | 'searchConnection'>
): Promise<Response> {
	const ticket = cookies.get(LOGIN_COOKIE);
	const user = await auth.getUser(request.headers);
	// Without the right session, the settings ask to log in, or say that only admins can open them.
	const result =
		user?.role === 'admin' ? await searchConnection.finish(ticket, url.searchParams) : undefined;

	return new Response(null, {
		status: 303,
		headers: {
			location: SITE_SETTINGS_PATH + (result ? `?google=${result}` : ''),
			// Each works only once.
			'set-cookie': cookies.serialize(LOGIN_COOKIE, '', { path: LOGIN_COOKIE_PATH, maxAge: 0 }),
			'cache-control': 'no-store',
			// The address has a code in it.
			'referrer-policy': 'no-referrer'
		}
	});
}
