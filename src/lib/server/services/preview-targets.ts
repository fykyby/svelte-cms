import { and, asc, desc, eq, isNotNull, sql, type SQL } from 'drizzle-orm';
import type { CmsConfig } from '../../core/config.js';
import type { PreviewTarget } from '../../core/preview.js';
import type { Database } from '../db/index.js';
import { items, pages, siteSettings } from '../db/schema.js';
import { getItemPaths, getTemplates, type AddressedItem } from './item-paths.js';

/*
 * Where editors can see a draft. Previews show every draft on the site, so nothing has to be live.
 */

type Reader = Pick<Database, 'select'>;

/** How many items to try, as those that don't point to all they need have no address. */
const MAX_TRIED_ITEMS = 50;

/** Where the draft of an item is shown. `data` is what its draft has. */
export async function findItemPreview(
	db: Reader,
	config: CmsConfig,
	item: AddressedItem
): Promise<PreviewTarget> {
	const templates = await getTemplates(db, [item.collection], 'draft');
	if (!templates.size) return { problem: 'There is no page to show the items of this collection' };

	const [path] = await getItemPaths(db, config, [item], templates, 'draft');
	return path === undefined
		? { problem: 'Its address needs items that it does not point to yet' }
		: { path };
}

/** Where the draft of a page is shown. The page of a collection shows its newest item. */
export async function findPagePreview(
	db: Reader,
	config: CmsConfig,
	{ path, collection }: Pick<typeof pages.$inferSelect, 'path' | 'collection'>
): Promise<PreviewTarget> {
	if (collection === null) return { path };

	const newest = await db
		.select({ collection: items.collection, slug: items.slug, draft: items.draft })
		.from(items)
		.where(eq(items.collection, collection))
		.orderBy(desc(items.createdAt), desc(items.id))
		.limit(MAX_TRIED_ITEMS);
	const paths = await getItemPaths(
		db,
		config,
		newest.map(({ draft, ...item }) => ({ ...item, data: draft.data })),
		new Map([[collection, path]]),
		'draft'
	);
	const found = paths.find((path) => path !== undefined);
	return found === undefined
		? { problem: 'There is no item to show on this page yet' }
		: { path: found };
}

/**
 * A page that shows something in its draft, such as a layout. Preferably one with an address of its
 * own that visitors know, and not the one for addresses that lead nowhere.
 */
export async function findPreviewWith(
	db: Reader,
	config: CmsConfig,
	isShown: SQL,
	problem: string
): Promise<PreviewTarget> {
	const select = (filter: SQL | undefined) =>
		db
			.select({ path: pages.path, collection: pages.collection })
			.from(pages)
			.where(filter)
			.orderBy(
				sql`${pages.id} = (select ${siteSettings.notFoundPage} from ${siteSettings})`,
				sql`${pages.published} is null`,
				asc(pages.path)
			);

	const [own] = await select(and(isShown, sql`${pages.collection} is null`)).limit(1);
	if (own) return { path: own.path };

	// Each collection has at most one, so there are few.
	for (const page of await select(and(isShown, isNotNull(pages.collection)))) {
		const target = await findPagePreview(db, config, page);
		if ('path' in target) return target;
	}
	return { problem };
}
