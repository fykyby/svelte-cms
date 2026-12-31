import { error, redirect } from '@sveltejs/kit';
import { getRequestEvent, query } from '$app/server';
import type { PageContent } from '../core/content.js';
import { addressSchema } from '../core/pagination.js';
import { normalizePath } from '../core/paths.js';
import type { MaintenanceMessage } from '../core/site-settings.js';
import { getServices, markMaintenance, markNotFound, markRedirected } from '../server/context.js';

/** `canonical` is the full address that search engines should list. Missing on the page for addresses that lead nowhere. */
type PageResult =
	| (PageContent & { canonical?: string })
	| { redirectTo: string }
	| { maintenance: MaintenanceMessage };

/** The live page at a path, a redirect, the page for addresses that lead nowhere, or only a message during maintenance. Public: it must never return drafts. */
export const getPage = query(
	addressSchema,
	async ({ path, page: number, params }): Promise<PageResult> => {
		const { pages, redirects, searchEngines, siteSettings } = await getServices();

		// Before anything else, so that no content of the site is sent.
		const maintenance = await siteSettings.getMaintenanceMessage();
		if (maintenance) {
			if (!getRequestEvent().isRemoteRequest) markMaintenance();
			return { maintenance };
		}

		const page = await pages.getPublished(path, number, params);
		if (page) {
			const { address, ...content } = page;
			return { ...content, canonical: searchEngines.toUrl(address) };
		}

		const target = await redirects.resolve(normalizePath(path));
		if (!target) {
			const notFound = await pages.getNotFound();
			if (!notFound) error(404, 'Page not found');
			if (!getRequestEvent().isRemoteRequest) markNotFound();
			return notFound;
		}

		// Followed by `CmsPage`: SvelteKit would leave the old path in the browser's history.
		if (getRequestEvent().isRemoteRequest) return { redirectTo: target.href };

		markRedirected();
		// Admins decide where redirects go, and only web addresses can be saved.
		redirect(target.type === 'permanent' ? 301 : 302, target.href, { external: true });
	}
);

/** The icons of the site, if a favicon was chosen. Public. */
export const getSiteIcons = query(async () => (await getServices()).media.getSiteIcons());
