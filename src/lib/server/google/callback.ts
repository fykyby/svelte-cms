import type { RequestEvent } from '@sveltejs/kit';
import { GOOGLE_CALLBACK_PATH, SEARCH_PERFORMANCE_PATH } from '../../core/paths.js';
import { LOGIN_COOKIE, LOGIN_COOKIE_PATH } from './login-cookie.js';
import type { Services } from '../cms.js';

export const isGoogleCallback = (url: URL): boolean => url.pathname === GOOGLE_CALLBACK_PATH;

/** Where Google sends an admin back to. The page for search performance then says how it went. */
export async function serveGoogleCallback(
	{ request, url, cookies }: RequestEvent,
	{ auth, searchConnection }: Pick<Services, 'auth' | 'searchConnection'>
): Promise<Response> {
	const ticket = cookies.get(LOGIN_COOKIE);
	const user = await auth.getUser(request.headers);
	// Without a session, that page asks to log in. Only admins can connect an account.
	const result =
		user?.role === 'admin' ? await searchConnection.finish(ticket, url.searchParams) : undefined;

	return new Response(null, {
		status: 303,
		headers: {
			location: SEARCH_PERFORMANCE_PATH + (result ? `?google=${result}` : ''),
			// Each works only once.
			'set-cookie': cookies.serialize(LOGIN_COOKIE, '', { path: LOGIN_COOKIE_PATH, maxAge: 0 }),
			'cache-control': 'no-store',
			// The address has a code in it.
			'referrer-policy': 'no-referrer'
		}
	});
}
