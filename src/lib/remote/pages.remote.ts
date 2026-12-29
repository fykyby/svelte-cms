import { error, redirect } from '@sveltejs/kit';
import * as v from 'valibot';
import { getRequestEvent, query } from '$app/server';
import { normalizePath } from '../core/paths.js';
import { getServices, markRedirected } from '../server/context.js';

/** The live page at a path, or a redirect if there is one instead. Public: it must never return drafts. */
export const getPage = query(v.pipe(v.string(), v.maxLength(2048)), async (path) => {
	const { pages, redirects } = await getServices();
	const page = await pages.getPublished(path);
	if (page) return page;

	const target = await redirects.resolve(normalizePath(path));
	if (!target) error(404, 'Page not found');

	// Followed by `CmsPage`: SvelteKit would leave the old path in the browser's history.
	if (getRequestEvent().isRemoteRequest) return { redirectTo: target };

	markRedirected();
	// Admins decide where redirects go, and only web addresses can be saved.
	redirect(301, target, { external: true });
});
