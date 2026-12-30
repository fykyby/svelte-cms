import { error, redirect } from '@sveltejs/kit';
import * as v from 'valibot';
import { getRequestEvent, query } from '$app/server';
import { listSchema, MAX_SEARCH_LENGTH } from '../core/pagination.js';
import { normalizePath } from '../core/paths.js';
import { getServices, markNotFound, markRedirected } from '../server/context.js';

/** What is in the address: its path, and the page of the lists on it and what the visitor chose. */
const addressSchema = v.object({
	path: v.pipe(v.string(), v.maxLength(2048)),
	page: listSchema.entries.page,
	params: v.record(v.string(), v.pipe(v.string(), v.maxLength(MAX_SEARCH_LENGTH)))
});

/** The live page at a path, a redirect, or the page for addresses that lead nowhere. Public: it must never return drafts. */
export const getPage = query(addressSchema, async ({ path, page: number, params }) => {
	const { pages, redirects } = await getServices();
	const page = await pages.getPublished(path, number, params);
	if (page) return page;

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
});

/** The icons of the site, if a favicon was chosen. Public. */
export const getSiteIcons = query(async () => (await getServices()).media.getSiteIcons());
