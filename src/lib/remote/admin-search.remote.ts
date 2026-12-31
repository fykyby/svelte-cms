import * as v from 'valibot';
import { form, query } from '$app/server';
import { addressSchema } from '../core/pagination.js';
import { searchPerformanceSchema } from '../core/search-performance.js';
import { getServices } from '../server/context.js';
import { requireAdmin, requireEditor } from '../server/guard.js';

/** Whether the app has a key for Google Search Console. Without one, the admin shows none of this. */
export const hasSearchConsole = query(async () => {
	await requireEditor();
	return (await getServices()).searchPerformance.isSet;
});

/** How often people found the site, or one page of it, in Google. */
export const getSearchPerformance = query(searchPerformanceSchema, async (options) => {
	await requireEditor();
	return (await getServices()).searchPerformance.getPerformance(options);
});

/** Whether Google shows a page in its results. */
export const inspectPage = query(addressSchema.entries.path, async (path) => {
	await requireEditor();
	return (await getServices()).searchPerformance.inspect(path);
});

export const getSitemapStatus = query(async () => {
	await requireEditor();
	return (await getServices()).searchPerformance.getSitemap();
});

/** Tells Google where the sitemap is. */
export const submitSitemap = form(v.object({}), async () => {
	await requireAdmin();
	const { problem } = await (await getServices()).searchPerformance.submitSitemap();
	if (!problem) await getSitemapStatus().refresh();
	return { problem };
});
