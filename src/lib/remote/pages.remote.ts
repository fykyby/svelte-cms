import { error, redirect } from '@sveltejs/kit';
import * as v from 'valibot';
import { getRequestEvent, query } from '$app/server';
import type { PageContent } from '../core/content.js';
import type { Location } from '../core/locations.js';
import { addressSchema } from '../core/pagination.js';
import { normalizePath } from '../core/paths.js';
import type { PageMetadata } from '../core/page-metadata.js';
import type { MaintenanceMessage } from '../core/site-settings.js';
import {
	getServices,
	isGone,
	markCacheable,
	markLoginRequired,
	markMaintenance,
	markNotFound,
	markRedirected
} from '../server/context.js';
import { findLogin } from '../server/guard.js';
import { keepPageContent, keepSiteContent } from '../server/kept-content.js';

/** The page for addresses that lead nowhere has no `metadata`. */
type PageResult =
	| (PageContent & { metadata?: PageMetadata })
	| { redirectTo: string }
	/** Only for visitors who are logged in. */
	| { loginAt: string }
	| { maintenance: MaintenanceMessage };

/** The live page at an address with its metadata, or the message during maintenance. */
async function loadPage({ path, page: number, params }: v.InferOutput<typeof addressSchema>) {
	const { pages, searchEngines, siteSettings } = await getServices();

	// Before anything else, so that no content of the site is sent.
	const maintenance = await siteSettings.getMaintenanceMessage();
	if (maintenance) return { maintenance };

	const page = await pages.getPublished(path, number, params);
	if (!page) return;
	const { title, description, index, breadcrumbs, layout, blocks, loginRequired, skipCache } = page;
	const metadata = await searchEngines.describePage(page);
	return {
		content: { title, description, index, breadcrumbs, layout, blocks, metadata },
		loginRequired,
		// Few people search for the same.
		canKeep: !skipCache && !params.search
	};
}

/** The same address always has the same one. */
const getContentKey = ({ path, page, params }: v.InferOutput<typeof addressSchema>) =>
	JSON.stringify([normalizePath(path), page, Object.entries(params).sort()]);

/** The live page at a path, a redirect, the page for addresses that lead nowhere, or only a message during maintenance. Public: it must never return drafts. */
export const getPage = query(addressSchema, async (address): Promise<PageResult> => {
	const { path, page: number, params } = address;
	const { pages, redirects } = await getServices();

	// The same for everyone. Turning on maintenance mode throws out what is kept.
	const found = await keepPageContent(
		getContentKey(address),
		() => loadPage(address),
		(found) => !!found?.canKeep
	);
	if (found?.maintenance) {
		if (!getRequestEvent().isRemoteRequest) markMaintenance();
		return { maintenance: found.maintenance };
	}

	// Said by the `handle` hook, for an address like `/?p=123`.
	const { locals, isRemoteRequest } = getRequestEvent();
	const gone = !isRemoteRequest && isGone(locals);
	const page = gone ? undefined : found;
	if (page?.loginRequired) {
		markLoginRequired();
		const query = new URLSearchParams(params);
		if (number && number > 1) query.set('page', String(number));
		const normalized = normalizePath(path);
		const next = query.size ? `${normalized}?${query}` : normalized;
		const login = await findLogin(normalized, next);
		if (login) {
			if (isRemoteRequest) return { loginAt: login };
			redirect(302, login);
		}
	}
	if (page) {
		void pages.keepErrorPage();
		if (!page.loginRequired && page.canKeep) markCacheable();
		return page.content;
	}

	const target = gone ? { type: 'gone' as const } : await redirects.resolve(normalizePath(path));
	if (!target || target.type === 'gone') {
		const status = target ? 410 : 404;
		const notFound = await pages.getNotFound();
		if (!notFound) error(status, target ? 'This page is gone' : 'Page not found');
		if (!getRequestEvent().isRemoteRequest) markNotFound(status);
		return notFound;
	}

	// Followed by `CmsPage`: SvelteKit would leave the old path in the browser's history.
	if (getRequestEvent().isRemoteRequest) return { redirectTo: target.href };

	markRedirected();
	// Admins decide where redirects go, and only web addresses can be saved.
	redirect(target.type === 'permanent' ? 301 : 302, target.href, { external: true });
});

/**
 * The page for an error with this status: the one for addresses that lead nowhere, or the one for
 * everything else. Null if none is live. Public, and never fails on the server, as visitors would get
 * another error instead.
 */
export const getErrorPage = query(v.number(), async (status): Promise<PageContent | null> => {
	try {
		const { pages } = await getServices();
		const isNotFound = status === 404 || status === 410;
		return (await (isNotFound ? pages.getNotFound() : pages.getErrorPage())) ?? null;
	} catch (error) {
		console.error("The CMS couldn't read the page for an error", error);
		return null;
	}
});

/**
 * Where customers can come, and when, as the site settings say. Use it in any component of the app,
 * like `const locations = $derived(await getLocations())`. Public.
 */
export const getLocations = query(async (): Promise<Location[]> =>
	keepSiteContent('locations', async () => (await getServices()).searchEngines.getLocations())
);

/** The icons of the site, if a favicon was chosen. Public. */
export const getSiteIcons = query(() =>
	keepSiteContent('icons', async () => (await getServices()).media.getSiteIcons())
);
