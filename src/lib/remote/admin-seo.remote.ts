import { error } from '@sveltejs/kit';
import { match } from '$app/paths';
import { command, query } from '$app/server';
import { m } from '../paraglide/messages.js';
import { findHeadingProblems, findHeadings } from '../core/headings.js';
import { addressSchema } from '../core/pagination.js';
import { previewPath } from '../core/paths.js';
import { checkMoreSeoSchema, listSeoSchema } from '../core/seo.js';
import type { DraftText } from '../core/text/check.js';
import { readPageText } from '../core/text/page-text.js';
import { getServices } from '../server/context.js';
import { can } from '../core/permissions.js';
import { findEditor, requirePermission } from '../server/guard.js';
import { openPage } from '../server/open-page.js';
import type { SeoSite } from '../server/services/seo.js';

/**
 * What could be better for search engines, in everything that is live or in all drafts. If it has a `progress`, there is
 * more to find out with `checkMoreSeo`.
 */
export const checkSeo = query(listSeoSchema, async (options) => {
	await requirePermission('seo-check.view');
	return (await getServices()).seo.check(options, await getSite(options.drafts));
});

/** Opens more of the pages, for a few seconds. The browser calls it until all of them are checked. */
export const checkMoreSeo = command(checkMoreSeoSchema, async ({ drafts }) => {
	if (!can(await findEditor(), 'seo-check.view')) error(403, m.your_role_doesnt_allow_this());
	await (await getServices()).seo.checkMore(await getSite(drafts), drafts);
});

/**
 * What visitors would read at a path if every draft on the site were published. Null if the page can't
 * be opened.
 */
export const getDraftText = query(
	addressSchema.entries.path,
	async (path): Promise<DraftText | null> => {
		await requirePermission('seo-check.view');
		const preview = await (await getServices()).pages.getPreview(path);
		// The texts come from the app's components, so the page has to be rendered.
		const { status, html } = await openPage(previewPath(path), 'editor');
		if (!preview || status !== 200 || !html) return null;
		const { title, description = '' } = preview.content;
		return {
			title,
			description,
			text: readPageText(html),
			headings: findHeadingProblems(findHeadings(html))
		};
	}
);

async function getSite(drafts = false): Promise<SeoSite> {
	const { searchEngines, searchPerformance } = await getServices();
	return {
		isAppPath: (path) => isAppUrl(new URL(searchEngines.toUrl(path))),
		open: (path) => (drafts ? openPage(previewPath(path), 'editor') : openPage(path, 'visitor')),
		isConnected: async () => !drafts && (await searchPerformance.isConnected()),
		findContested: () => searchPerformance.getContested()
	};
}

/**
 * Whether the app has a route for an address, apart from the one that shows the CMS's pages. With only
 * a path, `match` would read the address of the request, which a query can't.
 */
async function isAppUrl(url: URL): Promise<boolean> {
	const id: string | undefined = (await match(url))?.id;
	return id !== undefined && !id.includes('[...');
}
