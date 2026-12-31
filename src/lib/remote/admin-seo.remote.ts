import { match } from '$app/paths';
import { query } from '$app/server';
import { listSeoSchema } from '../core/seo.js';
import { getServices } from '../server/context.js';
import { requireEditor } from '../server/guard.js';

/** What could be better for search engines, in everything that is live. */
export const checkSeo = query(listSeoSchema, async (options) => {
	await requireEditor();
	return (await getServices()).seo.check(options, isAppPath);
});

/** Whether the app has a route for a path, apart from the one that shows the CMS's pages. */
async function isAppPath(path: string): Promise<boolean> {
	const id: string | undefined = (await match(path))?.id;
	return id !== undefined && !id.includes('[...');
}
