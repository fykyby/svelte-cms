import * as v from 'valibot';
import { form, getRequestEvent, query } from '$app/server';
import { addressSchema } from '../core/pagination.js';
import { chooseSearchPropertySchema, searchPerformanceSchema } from '../core/search-performance.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import {
	LOGIN_COOKIE,
	LOGIN_COOKIE_AGE,
	LOGIN_COOKIE_PATH
} from '../server/google/login-cookie.js';
import { requireAdmin, requireEditor } from '../server/guard.js';

/** Whether there is a Google account to ask with. Without one, the admin only says how to connect it. */
export const hasSearchConsole = query(async () => {
	await requireEditor();
	return (await getServices()).searchPerformance.isConnected();
});

export const getSearchConnection = query(async () => {
	await requireAdmin();
	return (await getServices()).searchConnection.get();
});

/** Starts to connect a Google account. The browser then has to open `url`. */
export const connectGoogle = form(v.object({}), async () => {
	await requireAdmin();
	const { url, ticket } = await orInvalid(
		// Anything it throws has to end up in the promise.
		getServices().then(({ searchConnection }) => searchConnection.start())
	);
	getRequestEvent().cookies.set(LOGIN_COOKIE, ticket, {
		path: LOGIN_COOKIE_PATH,
		maxAge: LOGIN_COOKIE_AGE,
		httpOnly: true,
		sameSite: 'lax'
	});
	return { url };
});

/** The sites in Search Console that the connected account can read. */
export const getSearchProperties = query(async () => {
	await requireAdmin();
	return (await getServices()).searchConnection.listProperties();
});

export const chooseSearchProperty = form(chooseSearchPropertySchema, async ({ property }) => {
	await requireAdmin();
	await orInvalid((await getServices()).searchConnection.chooseProperty(property));
	await Promise.all([getSearchConnection().refresh(), hasSearchConsole().refresh()]);
	return { property };
});

export const disconnectGoogle = form(v.object({}), async () => {
	await requireAdmin();
	await (await getServices()).searchConnection.disconnect();
	await Promise.all([getSearchConnection().refresh(), hasSearchConsole().refresh()]);
	return { disconnected: true };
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
