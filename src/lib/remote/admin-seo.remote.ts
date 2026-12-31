import { match } from '$app/paths';
import { getRequestEvent, query } from '$app/server';
import { checkLaunch } from '../core/launch.js';
import { listSeoSchema } from '../core/seo.js';
import { getServices } from '../server/context.js';
import { requireEditor } from '../server/guard.js';
import type { OpenedPage } from '../server/services/seo.js';

/** What could be better for search engines, in everything that is live. */
export const checkSeo = query(listSeoSchema, async (options) => {
	await requireEditor();
	const { seo, searchEngines, searchPerformance } = await getServices();
	return seo.check(options, {
		isAppPath: (path) => isAppUrl(new URL(searchEngines.toUrl(path))),
		open: openPage,
		findContested: async () =>
			(await searchPerformance.isConnected()) ? searchPerformance.getContested() : undefined
	});
});

/** What to look at before the site goes live. */
export const getLaunchChecks = query(async () => {
	await requireEditor();
	const { pages, searchEngines, siteSettings } = await getServices();
	const [settings, hasHomePage] = await Promise.all([siteSettings.get(), pages.isLive('/')]);
	return checkLaunch({ origin: new URL(searchEngines.toUrl('/')).origin, settings, hasHomePage });
});

/** Opens a page of the site without the editor's session. This doesn't leave the server. */
async function openPage(path: string): Promise<OpenedPage> {
	const response = await getRequestEvent().fetch(encodeURI(path), {
		credentials: 'omit',
		headers: { accept: 'text/html' },
		redirect: 'manual'
	});
	const isPage = !!response.headers.get('content-type')?.startsWith('text/html');
	return { status: response.status, html: isPage ? await response.text() : '' };
}

/**
 * Whether the app has a route for an address, apart from the one that shows the CMS's pages. With only
 * a path, `match` would read the address of the request, which a query can't.
 */
async function isAppUrl(url: URL): Promise<boolean> {
	const id: string | undefined = (await match(url))?.id;
	return id !== undefined && !id.includes('[...');
}
