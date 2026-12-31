import { and, asc, eq, gt, isNotNull, not, sql } from 'drizzle-orm';
import { findCollection, type CmsConfig } from '../../core/config.js';
import { describeItemPage } from '../../core/content.js';
import type { CollectionDefinition } from '../../core/definitions.js';
import { findMediaIds, findTargetLinks, type FindInFields } from '../../core/fields.js';
import { showItem } from '../../core/items.js';
import { findReferences } from '../../core/relations.js';
import type { Database } from '../db/index.js';
import { items, pages } from '../db/schema.js';
import { getItemPaths, getTemplates, type FoundItem } from './item-paths.js';
import { getLinkPaths } from './links.js';
import { loadRelated, toLiveItem } from './live-items.js';
import type { MediaService } from './media.js';
import { selectsNotFoundPage } from './pages.js';

export type SearchEngineService = ReturnType<typeof createSearchEngineService>;

/** What the format of a sitemap allows. */
const MAX_ENTRIES = 50_000;

/** How many items are loaded at once. */
const BATCH_SIZE = 500;

export interface SitemapEntry {
	/** The full address. */
	url: string;
	/** When what visitors see last changed, if that is known. */
	changedAt: Date | null;
}

const LIVE_ITEM = {
	id: items.id,
	slug: items.slug,
	publishedAt: items.publishedAt,
	content: items.published,
	changedAt: items.publishedChangedAt
};

export function createSearchEngineService(
	db: Database,
	config: CmsConfig,
	media: Pick<MediaService, 'getFiles'>,
	origin: string
) {
	/** The full address of a path on the site, which can have a query. */
	const toUrl = (path: string): string => new URL(path, origin).href;

	return {
		toUrl,

		/**
		 * Every address that search engines can list: live pages and items that aren't hidden from them.
		 * It doesn't look at the setting for the whole site.
		 */
		async getSitemap(): Promise<SitemapEntry[]> {
			const [found, templates] = await Promise.all([
				db
					.select({
						path: pages.path,
						collection: pages.collection,
						changedAt: pages.publishedAt,
						index: sql<boolean>`(${pages.published} -> 'index') is distinct from 'false'::jsonb`
					})
					.from(pages)
					.where(and(isNotNull(pages.published), not(selectsNotFoundPage(db))))
					.orderBy(pages.path),
				getTemplates(db)
			]);

			const own = found.filter(({ collection }) => !collection);
			// A page goes before an item at the same path, even if it is hidden itself.
			const taken = new Set(own.map(({ path }) => path));
			const entries = new Map(
				own.filter(({ index }) => index).map(({ path, changedAt }) => [path, changedAt])
			);

			for (const { collection: name, index } of found) {
				const collection = name && index && findCollection(config, name);
				if (!collection) continue;
				for await (const { path, changedAt } of findItems(collection, templates)) {
					if (entries.size >= MAX_ENTRIES) break;
					if (!taken.has(path)) entries.set(path, changedAt);
				}
			}

			return [...entries]
				.slice(0, MAX_ENTRIES)
				.map(([path, changedAt]) => ({ url: toUrl(path), changedAt }));
		}
	};

	/** The live items of a collection that have an address and aren't hidden. */
	async function* findItems(
		collection: CollectionDefinition,
		templates: ReadonlyMap<string, string>
	): AsyncGenerator<{ path: string; changedAt: Date | null }> {
		let last: string | undefined;
		for (;;) {
			const rows = await db
				.select(LIVE_ITEM)
				.from(items)
				.where(
					and(
						eq(items.collection, collection.name),
						isNotNull(items.published),
						last === undefined ? undefined : gt(items.id, last)
					)
				)
				.orderBy(asc(items.id))
				.limit(BATCH_SIZE);
			const paths = await getItemPaths(
				db,
				config,
				rows.map(({ slug, content }) => ({
					collection: collection.name,
					slug,
					data: content?.data
				})),
				templates
			);
			const hidden = await findHidden(collection, rows, paths);
			for (const [index, { id, changedAt }] of rows.entries()) {
				const path = paths[index];
				if (path !== undefined && !hidden.has(id)) yield { path, changedAt };
			}

			last = rows.at(-1)?.id;
			if (rows.length < BATCH_SIZE) return;
		}
	}

	/** The ids of the items that the app's code hides, which sees them just as on their page. */
	async function findHidden(
		collection: CollectionDefinition,
		rows: FoundItem[],
		paths: (string | undefined)[]
	): Promise<Set<string>> {
		if (!collection.page) return new Set();

		const { fields } = collection;
		const live = rows.map((row, index) => toLiveItem(row, paths[index]));
		const related = await loadRelated(
			db,
			config,
			live.flatMap(({ data }) => findReferences(fields, data)),
			'published'
		);
		const shown = [
			...live.map(({ data }) => ({ fields, data })),
			...[...related.values()].map(({ collection, data }) => ({
				fields: findCollection(config, collection)?.fields ?? {},
				data
			}))
		];
		const findAll = (find: FindInFields) => [
			...new Set(shown.flatMap(({ fields, data }) => find(fields, data)))
		];
		const [files, links] = await Promise.all([
			media.getFiles(findAll(findMediaIds)),
			getLinkPaths(db, config, findAll(findTargetLinks), 'published')
		]);

		const isHidden = (item: (typeof live)[number]) => {
			try {
				const shownItem = showItem(fields, item, files, { related, links });
				return describeItemPage(collection, shownItem)?.index === false;
			} catch {
				// Its page fails the same way, but the others still belong in the sitemap.
				return true;
			}
		};
		return new Set(live.filter(isHidden).map(({ id }) => id));
	}
}
