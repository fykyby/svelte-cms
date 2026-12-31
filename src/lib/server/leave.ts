import * as v from 'valibot';
import { LEAVE_PATH, tabSchema } from '../core/presence.js';
import type { Services } from './cms.js';

export const isLeaveRequest = (url: URL): boolean => url.pathname === LEAVE_PATH;

/** Notes that an editor closes. The browser sends its tab with `sendBeacon`, and ignores the answer. */
export async function serveLeave(
	request: Request,
	{ auth, activity }: Pick<Services, 'auth' | 'activity'>
): Promise<Response> {
	if (request.method !== 'POST') {
		return new Response('Method not allowed', { status: 405, headers: { allow: 'POST' } });
	}

	const user = await auth.getUser(request.headers);
	if (!user) return new Response('Log in first', { status: 401 });
	const tab = await request.text();
	if (!v.is(tabSchema, tab)) return new Response('Unknown tab', { status: 400 });

	await activity.leave(tab, user.id);
	return new Response(null, { status: 204 });
}
