// Makes SvelteKit refuse to load this entry in the browser.
import '$app/server';
import type { Handle } from '@sveltejs/kit/hooks';
import { ADMIN_PATH, readPreviewPath } from '../core/paths.js';
import { closeConnection, openServices, type CmsOptions, type Services } from './cms.js';
import { isMaintenance, isNotFound, isRedirected, provideServices } from './context.js';
import { isLeaveRequest, serveLeave } from './leave.js';
import { isMediaRequest, serveMedia } from './media/serve.js';

export { logEmails } from './email/log-emails.js';
export { resend, type ResendOptions } from './email/resend.js';
export type { EmailMessage, EmailSender } from './email/sender.js';
export { smtp, type SmtpOptions } from './email/smtp.js';
export { localFiles } from './media/local-files.js';
export { s3, type S3Options } from './media/s3.js';
export type { MediaStorage } from './media/storage.js';
export type { CmsOptions, Services };

/** How long search engines wait before they come back during maintenance, in seconds. */
const MAINTENANCE_RETRY_AFTER = 60 * 60;

export interface Cms {
	/** Goes in `src/hooks.server.ts`. The CMS's remote functions need it. */
	handle: Handle;
	/** Reads and writes content from server code, such as a seed script. Checks no permissions. */
	services: () => Promise<Services>;
	/** Closes the database connection, so that a script can end. */
	close: () => Promise<void>;
}

export function createCms(options: CmsOptions): Cms {
	let opened: Promise<Services> | undefined;

	const services = () => {
		opened ??= openServices(options).catch((error: unknown) => {
			// The next request tries again.
			opened = undefined;
			throw error;
		});
		return opened;
	};

	return {
		handle: async ({ event, resolve }) => {
			if (isMediaRequest(event.url)) {
				const { media } = await services();
				return serveMedia({ method: event.request.method, url: event.url }, media);
			}

			if (isLeaveRequest(event.url)) return serveLeave(event.request, await services());

			provideServices(event.locals, services);

			// The route of a preview is the app's own, for all of its pages.
			const isPreview = readPreviewPath(event.url.pathname) !== undefined;
			if (isPreview || event.route.id?.startsWith(ADMIN_PATH)) {
				await (await services()).auth.renewSession(event);
			}

			const response = await resolve(event);

			// Drafts must not stay in a cache, where someone else could get them.
			if (isPreview) {
				response.headers.set('cache-control', 'private, no-store');
				response.headers.set('x-robots-tag', 'noindex');
			}

			// Browsers keep permanent redirects. Once a page moves back, that would send visitors in circles.
			if (response.status === 301 && isRedirected(event.locals)) {
				response.headers.set('cache-control', 'no-cache');
			}

			// A remote function can't set the status of the page that calls it.
			if (response.status === 200) {
				if (isMaintenance(event.locals)) {
					return withStatus(response, 503, {
						'retry-after': String(MAINTENANCE_RETRY_AFTER),
						// It would otherwise still show after the maintenance.
						'cache-control': 'no-store'
					});
				}
				if (isNotFound(event.locals)) return withStatus(response, 404);
			}

			return response;
		},
		services,
		close: async () => {
			opened = undefined;
			await closeConnection(options.databaseUrl);
		}
	};
}

function withStatus(
	response: Response,
	status: number,
	extraHeaders: Record<string, string> = {}
): Response {
	const headers = new Headers(response.headers);
	// Asking again with it would be answered as if there were a page.
	headers.delete('etag');
	for (const [name, value] of Object.entries(extraHeaders)) headers.set(name, value);
	return new Response(response.body, { status, headers });
}
