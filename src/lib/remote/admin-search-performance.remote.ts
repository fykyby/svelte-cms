import * as v from 'valibot';
import { form, query } from '$app/server';
import { addressSchema } from '../core/pagination.js';
import { searchPerformanceSchema } from '../core/search-performance.js';
import { can } from '../core/permissions.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireEditor, requirePermission } from '../server/guard.js';

/** Whether someone can see the numbers: their role has to allow it, and Google has to be connected. */
export const hasSearchConsole = query(async () => {
	const user = await requireEditor();
	if (!can(user, 'search-performance.view') && !can(user, 'seo-settings.edit')) return false;
	return (await getServices()).searchPerformance.isConnected();
});

export const getSearchConnection = query(async () => {
	await requirePermission('seo-settings.edit');
	return (await getServices()).searchConnection.get();
});

/** What to add to the DNS of a whole domain, so that Google can verify it. */
export const getSearchDnsRecord = query(async () => {
	await requirePermission('seo-settings.edit');
	return (await getServices()).searchConnection.getDnsRecord();
});

/** Lets Google check that the site belongs to the service account. */
export const verifySearchSite = form(v.object({}), async () => {
	await requirePermission('seo-settings.edit');
	await orInvalid((await getServices()).searchConnection.verify());
	await Promise.all([getSearchConnection().refresh(), hasSearchConsole().refresh()]);
	return { verified: true };
});

/** How often people found the site, or one page of it, in Google. */
export const getSearchPerformance = query(searchPerformanceSchema, async (options) => {
	await requirePermission('search-performance.view', 'seo-settings.edit');
	return (await getServices()).searchPerformance.getPerformance(options);
});

/** Whether Google shows a page in its results. */
export const inspectPage = query(addressSchema.entries.path, async (path) => {
	await requirePermission('search-performance.view', 'seo-settings.edit');
	return (await getServices()).searchPerformance.inspect(path);
});

export const getSitemapStatus = query(async () => {
	await requirePermission('search-performance.view', 'seo-settings.edit');
	return (await getServices()).searchPerformance.getSitemap();
});

/** Tells Google where the sitemap is. */
export const submitSitemap = form(v.object({}), async () => {
	await requirePermission('seo-settings.edit');
	const { problem } = await (await getServices()).searchPerformance.submitSitemap();
	if (!problem) await getSitemapStatus().refresh();
	return { problem };
});
