import { and, eq, inArray, isNotNull, ne, sql, type SQL } from 'drizzle-orm';
import type { CollectionDefinition } from '../../core/definitions.js';
import type { ItemList, ItemsQuery, ListId, LiveItem } from '../../core/items.js';
import { fillTemplatePath } from '../../core/slugs.js';
import type { Database } from '../db/index.js';
import { contains } from '../search.js';
import { items, pages } from '../db/schema.js';
import { passesFilter, savedText } from './item-filters.js';

type Reader = Pick<Database, 'select' | '$count'>;

const live = {
	id: items.id,
	slug: items.slug,
	publishedAt: items.publishedAt,
	published: items.published
};

const isLive = (collection: string) =>
	and(eq(items.collection, collection), isNotNull(items.published));

/** Whether visitors find an item at a path. */
export const itemIsLiveAt = (path: unknown): SQL<boolean> =>
	sql<boolean>`exists (select 1 from ${items}
		join ${pages} on ${pages}.collection = ${items}.collection
		where ${pages}.published is not null and ${items}.published is not null
			and replace(${pages}.path, '[slug]', ${items}.slug) = ${path})`;

/** The live item with a slug. */
export async function findLiveItem(
	db: Reader,
	{ name }: CollectionDefinition,
	slug: string,
	url: string
): Promise<LiveItem | undefined> {
	const [row] = await db
		.select(live)
		.from(items)
		.where(and(isLive(name), eq(items.slug, slug)));
	return row && toLiveItem(row, url);
}

/** The paths of the live pages for these collections, like `/posts/[slug]`. */
export async function getLiveTemplates(db: Reader, names: string[]): Promise<Map<string, string>> {
	if (!names.length) return new Map();
	const rows = await db
		.select({ collection: pages.collection, path: pages.path })
		.from(pages)
		.where(and(inArray(pages.collection, names), isNotNull(pages.published)));
	return new Map(rows.flatMap(({ collection, path }) => (collection ? [[collection, path]] : [])));
}

/** Loads the items for lists on a page. `page` is for those that have more pages. */
export async function loadLists(
	db: Reader,
	queries: ReadonlyMap<ListId, ItemsQuery>,
	page: number
): Promise<Map<ListId, ItemList<LiveItem>>> {
	const names = [...new Set([...queries.values()].map(({ collection }) => collection.name))];
	const templates = await getLiveTemplates(db, names);

	return new Map(
		await Promise.all(
			[...queries].map(async ([id, query]) => {
				const template = templates.get(query.collection.name);
				return [id, await loadList(db, query, template, page)] as const;
			})
		)
	);
}

async function loadList(
	db: Reader,
	{ collection, perPage, paginated, orderBy, order, filters = [], search, exclude }: ItemsQuery,
	template: string | undefined,
	page: number
): Promise<ItemList<LiveItem>> {
	const current = paginated ? page : 1;
	// Empty fields are saved as null or an empty text, and always go last.
	const key = orderBy
		? sql`nullif(nullif(${items.published} -> 'data' -> ${orderBy}::text, 'null'), '""')`
		: sql`${items.publishedAt}`;
	const filter = and(
		isLive(collection.name),
		...filters.map(passesFilter),
		search && contains(search.text, ...search.keys.map(savedText)),
		exclude === undefined ? undefined : ne(items.id, exclude)
	);
	const direction = order === 'asc' ? sql`asc` : sql`desc`;

	const [rows, count] = await Promise.all([
		db
			.select(live)
			.from(items)
			.where(filter)
			// The id keeps items with equal values from moving between pages.
			.orderBy(sql`${key} ${direction} nulls last`, items.id)
			.limit(perPage)
			.offset((current - 1) * perPage),
		paginated ? db.$count(items, filter) : undefined
	]);
	const total = count ?? rows.length;

	return {
		items: rows.map((row) =>
			toLiveItem(row, template === undefined ? undefined : fillTemplatePath(template, row.slug))
		),
		total,
		perPage,
		page: current,
		pageCount: Math.max(1, Math.ceil(total / perPage))
	};
}

function toLiveItem(
	{
		id,
		slug,
		publishedAt,
		published
	}: Pick<typeof items.$inferSelect, 'id' | 'slug' | 'publishedAt' | 'published'>,
	url: string | undefined
): LiveItem {
	return { id, slug, url, publishedAt: publishedAt ?? new Date(0), data: published?.data ?? {} };
}
