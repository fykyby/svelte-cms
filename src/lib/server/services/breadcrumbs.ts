import { and, inArray, isNotNull, isNull, not, sql } from 'drizzle-orm';
import type { Breadcrumb } from '../../core/breadcrumbs.js';
import type { CmsConfig } from '../../core/config.js';
import { summarize } from '../../core/fields.js';
import { DEFAULT_HOME_LABEL } from '../../core/site-settings.js';
import type { Database } from '../db/index.js';
import { pages, siteSettings } from '../db/schema.js';
import { matchItems } from './item-paths.js';
import { selectsNotFoundPage } from './pages.js';
import type { ContentVersion } from './version.js';

/**
 * The way from the home page to a page, by the pages and items above its path. What has no page is
 * left out. Empty if nothing is above it.
 */
export async function findBreadcrumbs(
	db: Database,
	config: CmsConfig,
	{ path, title }: { path: string; title: string },
	version: ContentVersion
): Promise<Breadcrumb[]> {
	if (path === '/') return [];
	const segments = path.split('/').slice(1, -1);
	const above = ['/', ...segments.map((_, index) => `/${segments.slice(0, index + 1).join('/')}`)];

	const [[settings], own, matches] = await Promise.all([
		db.select({ homeLabel: siteSettings.homeLabel }).from(siteSettings),
		db
			.select({ path: pages.path, title: sql<string>`${pages[version]} ->> 'title'` })
			.from(pages)
			.where(
				and(
					inArray(pages.path, above),
					isNotNull(pages[version]),
					isNull(pages.collection),
					not(selectsNotFoundPage(db))
				)
			),
		matchItems(db, config, above, version)
	]);
	const titles = new Map(
		matches
			.filter(({ asked, path }) => asked === path)
			.map(({ asked, collection, item }) => [
				asked,
				summarize(collection.fields, item.content?.data ?? {}) ?? item.slug
			])
	);
	// A page goes before an item at the same path.
	for (const { path, title } of own) titles.set(path, title);
	if (titles.has('/')) titles.set('/', settings?.homeLabel ?? DEFAULT_HOME_LABEL);

	const found = above.flatMap((path) => {
		const title = titles.get(path);
		return title === undefined ? [] : [{ title, href: encodeURI(path) }];
	});
	return found.length ? [...found, { title, href: encodeURI(path) }] : [];
}
