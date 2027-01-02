// Makes SvelteKit refuse to load this entry in the browser.
import '$app/server';
import { dev } from '$app/env';
import type { RequestEvent } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { readReferrer, withNext } from '../core/next-path.js';
import { ADMIN_PATH, isReservedPath, readPreviewPath } from '../core/paths.js';
import { VISITOR_ROLE } from '../core/users.js';
import { isPageRequest, serveCached } from './cached-pages.js';
import { isCrawlerFileRequest, serveCrawlerFile } from './crawler-files.js';
import { closeConnection, openServices, type CmsOptions, type Services } from './cms.js';
import {
	getNotFoundStatus,
	isLoginRequired,
	isMaintenance,
	isRedirected,
	markGone,
	provideServices
} from './context.js';
import { prepareLanguage } from './language.js';
import { isLeaveRequest, serveLeave } from './leave.js';
import { isMediaRequest, serveMedia } from './media/serve.js';
import { isSigned } from './media/signed-links.js';
import { hasSession } from './services/auth.js';

export { cms, type CmsApi, type ItemsApi } from './api.js';
export type { VisitorAuthApi } from './auth-api.js';
export type { VisitorOptions } from './visitors.js';
export type { SiteUser } from '../core/users.js';
export type { AppFile, LinkOptions, UploadOptions } from './services/app-files.js';
export { ContentError } from '../core/content.js';
export type { AppEmail } from './email/app-email.js';
export type { AppItem, ItemInput } from './services/app-items.js';
export type { AppPage } from './services/pages.js';
export type { PageCacheOptions } from './services/page-cache.js';
export { logEmails } from './email/log-emails.js';
export { resend, type ResendOptions } from './email/resend.js';
export type { EmailMessage, EmailSender } from './email/sender.js';
export { smtp, type SmtpOptions } from './email/smtp.js';
export { localFiles } from './media/local-files.js';
export { s3, type S3Options } from './media/s3.js';
export type { MediaStorage } from './media/storage.js';
export {
	searchConsole,
	type SearchConsole,
	type SearchConsoleOptions
} from './google/search-console.js';
export type { CmsOptions, Services };

const MAINTENANCE_HEADERS = {
	/** How long search engines wait before they come back, in seconds. */
	'retry-after': String(60 * 60),
	// It would otherwise still show after the maintenance.
	'cache-control': 'no-store'
};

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

	/** Whether search engines can list the site. */
	const isIndexed = async (request: Request) => {
		try {
			const { pageCache, siteSettings } = await services();
			if (dev) return await siteSettings.isIndexed();
			return await pageCache.rememberSite(request, 'indexed', () => siteSettings.isIndexed());
		} catch (error) {
			// The app's own pages have to work without the database.
			console.error("The CMS couldn't check if search engines can list the site", error);
			return true;
		}
	};

	/** Where an address like `/?p=123` leads. A page's remote function can't read what follows its path. */
	const findQueryRedirect = async ({ request, url, isRemoteRequest }: RequestEvent) => {
		if (!url.search || isRemoteRequest || !['GET', 'HEAD'].includes(request.method)) return;
		if (isReservedPath(url.pathname)) return;
		try {
			return await (await services()).redirects.resolveQuery(url);
		} catch (error) {
			// The app's own pages have to work without the database.
			console.error("The CMS couldn't look for a redirect", error);
		}
	};

	/** Starts to read the version of the cache, which the page needs once it is known who asks for it. */
	const readCacheVersion = async (event: RequestEvent) => {
		if (dev || !isPageRequest(event)) return;
		await (await services()).pageCache.getState(event.request);
	};

	/** Everything but the files and addresses that the CMS answers itself. */
	const respond: Handle = async ({ event, resolve }) => {
		// The route of a preview is the app's own, for all of its pages.
		const isPreview = readPreviewPath(event.url.pathname) !== undefined;
		const isAdmin = !!event.route.id?.startsWith(ADMIN_PATH);
		const isVisitor = !!options.visitors && hasSession(event.cookies);
		// Without waiting for it. If it fails, what needs it finds out by itself.
		if (isPreview || isAdmin || isVisitor) readCacheVersion(event).catch(() => {});
		if (isPreview || isAdmin) {
			const { auth } = await services();
			await auth.renewSession(event);
			prepareLanguage(event, (await auth.getUser(event))?.language);
		} else if (isVisitor) {
			try {
				await (await services()).auth.renewSession(event);
			} catch (error) {
				// The app's own pages have to work without the database.
				console.error("The CMS couldn't renew a visitor's session", error);
			}
		}

		const response = await resolve(event);

		// Drafts must not stay in a cache, where someone else could get them.
		if (isPreview || isLoginRequired(event.locals)) {
			response.headers.set('cache-control', 'private, no-store');
		}
		// Nor what only this visitor sees.
		else if (isVisitor && !response.headers.has('cache-control')) {
			response.headers.set('cache-control', 'private, no-cache');
		}

		if (isPreview || isAdmin || (isPage(response) && !(await isIndexed(event.request)))) {
			response.headers.set('x-robots-tag', 'noindex');
		}

		// Browsers keep permanent redirects. Once a page moves back, that would send visitors in circles.
		if (response.status === 301 && isRedirected(event.locals)) {
			response.headers.set('cache-control', 'no-cache');
		}

		// A remote function can't set the status of the page that calls it.
		if (response.status === 200) {
			if (isMaintenance(event.locals)) {
				return withStatus(response, 503, MAINTENANCE_HEADERS);
			}
			const notFound = getNotFoundStatus(event.locals);
			if (notFound) return withStatus(response, notFound);
		}

		return response;
	};

	return {
		handle: async ({ event, resolve }) => {
			if (isMediaRequest(event.url)) {
				const { auth, media } = await services();
				return serveMedia({ method: event.request.method, url: event.url }, media, {
					findUser: async () => {
						const user = await auth.getSiteUser(event);
						// Visitors who logged in before the app turned accounts off don't count.
						if (!options.visitors && user?.role === VISITOR_ROLE) return;
						return user && { ...user, permissions: (await auth.getUser(event))?.permissions };
					},
					isSigned: isSigned(options.secret, event.url),
					signInUrl: options.visitors && findSignIn(event, options.visitors.signInPath)
				});
			}

			if (isLeaveRequest(event.url)) return serveLeave(event, await services());

			if (isCrawlerFileRequest(event)) {
				return serveCrawlerFile(event.url, await services(), MAINTENANCE_HEADERS);
			}

			provideServices(event.locals, services);

			const redirect = await findQueryRedirect(event);
			if (redirect?.type === 'gone') markGone(event.locals);
			else if (redirect) {
				const isPermanent = redirect.type === 'permanent';
				return new Response(null, {
					status: isPermanent ? 301 : 302,
					headers: {
						location: redirect.href,
						// As below.
						...(isPermanent ? { 'cache-control': 'no-cache' } : {})
					}
				});
			}

			// While developing, changes to the components have to show at once.
			if (!options.pageCache || dev) return respond({ event, resolve });
			return serveCached(
				event,
				options.config,
				async () => (await services()).pageCache,
				async () => respond({ event, resolve })
			);
		},
		services,
		close: async () => {
			opened = undefined;
			await closeConnection(options.databaseUrl);
		}
	};
}

/**
 * Where to log in for a file, which leads back to the page that links to it. Without one, such as from
 * an email, it leads to the file.
 */
function findSignIn({ request, url }: RequestEvent, signInPath: string): string {
	const page = readReferrer(request.headers.get('referer'), url.origin);
	const isPage = page && !isReservedPath(page) && page.split('?')[0] !== signInPath;
	return withNext(signInPath, isPage ? page : url.pathname);
}

/** Whether a response is one that search engines could list. */
const isPage = (response: Response) =>
	response.status === 200 && !!response.headers.get('content-type')?.startsWith('text/html');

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
