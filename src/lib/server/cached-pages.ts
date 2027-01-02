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

/**
 * Answers with the page that was kept for this address, or keeps the one that `respond` makes. Only
 * for visitors who aren't logged in, as all of them get the same. Everyone else still gets the content
 * of pages from memory, which `getPage` takes care of, as it does for links inside the site.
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
	const { origin, pathname, search } = event.url;
	const key = origin + pathname + search;
	const kept = cache.memory.find(key, state.version, state.maxAge);
	if (kept) return toResponse(kept);

	const response = await respond();
	if (!isCacheable(event.locals) || response.status !== 200) return response;
	if (response.headers.has('set-cookie')) return response;
	if (!isWholePage(response)) return response;
	// Browsers ask each time if it is still the same, and nobody else keeps it.
	response.headers.set('cache-control', 'private, no-cache');
	const page: KeptPage = {
		body: new Uint8Array(await response.arrayBuffer()),
		headers: [...response.headers]
	};
	cache.memory.keep(key, state.version, page);
	return toResponse(page);
}

const toResponse = ({ body, headers }: KeptPage) => new Response(body, { headers });

function canBeCached(
	{ request, url, cookies, isRemoteRequest, isDataRequest }: PageRequest,
	config: CmsConfig
): boolean {
	if (request.method !== 'GET' || isRemoteRequest || isDataRequest) return false;
	if (hasAuthCookie(cookies)) return false;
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
