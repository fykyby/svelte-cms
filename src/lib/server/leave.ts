import type { RequestEvent } from '@sveltejs/kit';
import * as v from 'valibot';
import { LEAVE_PATH, leaveDraftSchema } from '../core/presence.js';
import type { Services } from './cms.js';

export const isLeaveRequest = (url: URL): boolean => url.pathname === LEAVE_PATH;

/** Notes that an editor closes. The browser sends its tab with `sendBeacon`, and ignores the answer. */
export async function serveLeave(
	{ request, cookies }: Pick<RequestEvent, 'request' | 'cookies'>,
	{ auth, activity }: Pick<Services, 'auth' | 'activity'>
): Promise<Response> {
	if (request.method !== 'POST') {
		return new Response('Method not allowed', { status: 405, headers: { allow: 'POST' } });
	}

	const user = await auth.getUser({ request, cookies });
	if (!user) return new Response('Log in first', { status: 401 });
	const tab = v.safeParse(leaveDraftSchema, await request.text());
	if (!tab.success) return new Response('Unknown tab', { status: 400 });

	await activity.leave(tab.output, user.id);
	return new Response(null, { status: 204 });
}
