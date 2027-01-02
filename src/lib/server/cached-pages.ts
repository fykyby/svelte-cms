import type { RequestEvent } from '@sveltejs/kit';
import type { CmsConfig } from '../core/config.js';
import { isReservedPath } from '../core/paths.js';
import { getListParamNames } from '../core/visitors.js';
import { isCacheable } from './context.js';
import type { KeptPage } from './page-memory.js';
import { hasAuthCookie } from './services/auth.js';
import type { PageCacheService } from './services/page-cache.js';

type PageRequest = Pick<
	RequestEvent,
	'request' | 'url' | 'cookies' | 'isRemoteRequest' | 'isDataRequest' | 'locals'
>;

/** How the browser asks for the content of a page, after a click on a link: with `getPage`. */
const PAGE_DATA = /\/remote\/[^/]+\/getPage$/;

/** Whether a request is for a page, or for its content after a click on a link. */
export const isPageRequest = ({
	request,
	isRemoteRequest,
	isDataRequest
}: Pick<PageRequest, 'request' | 'isRemoteRequest' | 'isDataRequest'>): boolean =>
	request.method === 'GET' &&
	!isDataRequest &&
	(!isRemoteRequest || PAGE_DATA.test(new URL(request.url).pathname));

/**
 * Answers with the page that was kept for this address, or keeps the one that `respond` makes. The
 * same goes for the answers of `getPage`, for links inside the site. Only for visitors who aren't
 * logged in, as all of them get the same. Everyone else still gets the content of pages from memory,
 * which `getPage` takes care of.
 */
export async function serveCached(
	event: PageRequest,
	config: CmsConfig,
	open: () => Promise<PageCacheService>,
	respond: () => Promise<Response>
): Promise<Response> {
	if (!canBeCached(event, config)) return respond();

	let cache: PageCacheService;
	let state: Awaited<ReturnType<PageCacheService['getState']>>;
	try {
		cache = await open();
		state = await cache.getState(event.request);
	} catch {
		// The page itself says what is wrong, and the app's own pages have to work without the database.
		return respond();
	}
	if (!state) return respond();

	// With the origin, as that can come from a header that anyone can set.
	// The one of the request also says which remote function it is for, which that of the event doesn't.
	const { origin, pathname, search } = event.isRemoteRequest
		? new URL(event.request.url)
		: event.url;
	const key = origin + pathname + search;
	const kept = cache.memory.find(key, state.version, state.maxAge);
	if (kept) return toResponse(kept);

	const response = await respond();
	if (!isCacheable(event.locals) || response.status !== 200) return response;
	if (response.headers.has('set-cookie')) return response;
	if (!event.isRemoteRequest) {
		if (!isWholePage(response)) return response;
		// Browsers ask each time if it is still the same, and nobody else keeps it.
		response.headers.set('cache-control', 'private, no-cache');
	}
	const page: KeptPage = {
		body: new Uint8Array(await response.arrayBuffer()),
		headers: [...response.headers]
	};
	cache.memory.keep(key, state.version, page);
	return toResponse(page);
}

const toResponse = ({ body, headers }: KeptPage) => new Response(body, { headers });

function canBeCached(event: PageRequest, config: CmsConfig): boolean {
	const { url, cookies, isRemoteRequest } = event;
	if (!isPageRequest(event) || hasAuthCookie(cookies)) return false;
	if (isRemoteRequest) return true;
	if (isReservedPath(url.pathname)) return false;
	// Others end up in the links of the page, such as what newsletters add. Few people search for the same.
	const names = getListParamNames(config);
	return [...url.searchParams.keys()].every(
		(name) => name === 'page' || (name !== 'search' && names.has(name))
	);
}

/** Whether it is a page that can be sent again as it is. */
function isWholePage({ headers }: Response): boolean {
	return (
		!!headers.get('content-type')?.startsWith('text/html') &&
		// Without one, the page is still being sent.
		headers.has('etag') &&
		// The app said what to do with it.
		!headers.has('cache-control') &&
		// These must be new each time.
		!headers.get('content-security-policy')?.includes("'nonce-")
	);
}
