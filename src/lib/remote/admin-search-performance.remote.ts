import * as v from 'valibot';
import { form, query } from '$app/server';
import { addressSchema } from '../core/pagination.js';
import { searchPerformanceSchema } from '../core/search-performance.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireAdmin, requireEditor } from '../server/guard.js';

/** Whether the numbers can be read. Until then, the admin only says how to connect Google. */
export const hasSearchConsole = query(async () => {
	await requireEditor();
	return (await getServices()).searchPerformance.isConnected();
});

export const getSearchConnection = query(async () => {
	await requireAdmin();
	return (await getServices()).searchConnection.get();
});

/** What to add to the DNS of a whole domain, so that Google can verify it. */
export const getSearchDnsRecord = query(async () => {
	await requireAdmin();
	return (await getServices()).searchConnection.getDnsRecord();
});

/** Lets Google check that the site belongs to the service account. */
export const verifySearchSite = form(v.object({}), async () => {
	await requireAdmin();
	await orInvalid((await getServices()).searchConnection.verify());
	await Promise.all([getSearchConnection().refresh(), hasSearchConsole().refresh()]);
	return { verified: true };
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
