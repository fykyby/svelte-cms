import { and, asc, eq, gt, isNotNull } from 'drizzle-orm';
import type { CmsConfig } from '../../core/config.js';
import { describeItemPage } from '../../core/content.js';
import type { CollectionDefinition, ItemPage } from '../../core/definitions.js';
import type { LiveItem } from '../../core/items.js';
import type { Database } from '../db/index.js';
import { items } from '../db/schema.js';
import { getItemPaths } from './item-paths.js';
import { toLiveItem } from './live-items.js';
import type { MediaService } from './media.js';
import { createItemReader } from './shown-items.js';
import type { ContentVersion } from './version.js';

/** How many items are loaded at once. */
const BATCH_SIZE = 500;

export interface ItemPageInfo {
	/** Its `url` is undefined if visitors can't open it. */
	item: LiveItem;
	changedAt: Date | null;
	/** What the app's code says about its page, if it does. */
	head?: ItemPage;
	/** Whether that code fails. The page fails the same way. */
	failed: boolean;
}

/**
 * Goes through all items of a collection that have the `version`. `templates` has the paths of the pages
 * for items, in the same version.
 */
export async function* findItemPages(
	db: Database,
	config: CmsConfig,
	media: Pick<MediaService, 'getFiles'>,
	collection: CollectionDefinition,
	templates: ReadonlyMap<string, string>,
	version: ContentVersion = 'published'
): AsyncGenerator<ItemPageInfo> {
	let last: string | undefined;
	for (;;) {
		const rows = await db
			.select({
				id: items.id,
				slug: items.slug,
				publishedAt: items.publishedAt,
				content: items[version],
				changedAt: items.publishedChangedAt
			})
			.from(items)
			.where(
				and(
					eq(items.collection, collection.name),
					isNotNull(items[version]),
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
			templates,
			version
		);
		const live = rows.map((row, index) => toLiveItem(row, paths[index]));
		const describe = await createDescriber(db, config, media, collection, live, version);
		for (const [index, item] of live.entries()) {
			yield { item, changedAt: rows[index]?.changedAt ?? null, ...describe(item) };
		}

		last = rows.at(-1)?.id;
		if (rows.length < BATCH_SIZE) return;
	}
}

/** Asks the app's code about items, which sees them just as on their page. */
async function createDescriber(
	db: Database,
	config: CmsConfig,
	media: Pick<MediaService, 'getFiles'>,
	collection: CollectionDefinition,
	live: LiveItem[],
	version: ContentVersion
): Promise<(item: LiveItem) => Pick<ItemPageInfo, 'head' | 'failed'>> {
	if (!collection.page) return () => ({ failed: false });

	const show = await createItemReader(db, config, media, collection, live, version);

	return (item) => {
		try {
			const head = describeItemPage(collection, show(item));
			return { head, failed: false };
		} catch {
			// The other items still work.
			return { failed: true };
		}
	};
}
