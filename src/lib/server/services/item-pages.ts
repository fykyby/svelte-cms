import { and, asc, eq, gt, isNotNull } from 'drizzle-orm';
import { findCollection, type CmsConfig } from '../../core/config.js';
import { describeItemPage } from '../../core/content.js';
import type { CollectionDefinition, ItemPage } from '../../core/definitions.js';
import { findMediaIds, findTargetLinks, type FindInFields } from '../../core/fields.js';
import { showItem, type LiveItem } from '../../core/items.js';
import { findReferences } from '../../core/relations.js';
import type { Database } from '../db/index.js';
import { items } from '../db/schema.js';
import { getItemPaths } from './item-paths.js';
import { getLinkPaths } from './links.js';
import { loadRelated, toLiveItem } from './live-items.js';
import type { MediaService } from './media.js';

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

/** Goes through all live items of a collection. `templates` has the paths of the live pages for items. */
export async function* findItemPages(
	db: Database,
	config: CmsConfig,
	media: Pick<MediaService, 'getFiles'>,
	collection: CollectionDefinition,
	templates: ReadonlyMap<string, string>
): AsyncGenerator<ItemPageInfo> {
	let last: string | undefined;
	for (;;) {
		const rows = await db
			.select({
				id: items.id,
				slug: items.slug,
				publishedAt: items.publishedAt,
				content: items.published,
				changedAt: items.publishedChangedAt
			})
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
		const live = rows.map((row, index) => toLiveItem(row, paths[index]));
		const describe = await createDescriber(db, config, media, collection, live);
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
	live: LiveItem[]
): Promise<(item: LiveItem) => Pick<ItemPageInfo, 'head' | 'failed'>> {
	if (!collection.page) return () => ({ failed: false });

	const { fields } = collection;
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

	return (item) => {
		try {
			const head = describeItemPage(collection, showItem(fields, item, files, { related, links }));
			return { head, failed: false };
		} catch {
			// The other items still work.
			return { failed: true };
		}
	};
}
