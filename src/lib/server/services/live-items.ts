import { and, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import type { CmsConfig } from '../../core/config.js';
import type { CollectionDefinition } from '../../core/definitions.js';
import { summarize } from '../../core/fields.js';
import {
	findTitleField,
	type ItemList,
	type ItemsQuery,
	type ListId,
	type LiveItem,
	type RelatedItem
} from '../../core/items.js';
import { findReferences, type Reference } from '../../core/relations.js';
import type { RelatedOption } from '../../core/visitors.js';
import type { Database } from '../db/index.js';
import { contains } from '../search.js';
import { items } from '../db/schema.js';
import { passesFilter, savedText } from './item-filters.js';
import { getItemPaths, getLiveTemplates } from './item-paths.js';

type Reader = Pick<Database, 'select' | '$count'>;

/** Visitors choose from a menu, which is no use with more options. */
const MAX_OPTIONS = 100;

const live = {
	id: items.id,
	slug: items.slug,
	publishedAt: items.publishedAt,
	published: items.published
};

const isLive = (collection: string) =>
	and(eq(items.collection, collection), isNotNull(items.published));

/**
 * Loads the live items that others point to, and those that these point to themselves. Relations in
 * the same collection are only followed once, just like where they are shown, as posts can point to
 * each other in a circle.
 */
export async function loadRelated(
	db: Reader,
	config: CmsConfig,
	references: Reference[]
): Promise<Map<string, RelatedItem>> {
	const found = new Map<string, RelatedItem>();
	/** Those of which all relations were followed. */
	const followed = new Set<string>();
	let missing = references;

	// Other collections can only be ones that were defined before, so this always ends.
	while (missing.length) {
		const collections = new Map(missing.map(({ collection }) => [collection.name, collection]));
		const names = [...collections.keys()];
		const [rows, templates] = await Promise.all([
			db
				.select({ ...live, collection: items.collection })
				.from(items)
				.where(
					and(
						inArray(items.id, [...new Set(missing.map(({ id }) => id))]),
						inArray(items.collection, names),
						isNotNull(items.published)
					)
				),
			getLiveTemplates(db, names)
		]);

		const paths = await getItemPaths(db, config, rows.map(toAddressed), templates);
		for (const [index, row] of rows.entries()) {
			found.set(row.id, { ...toLiveItem(row, paths[index]), collection: row.collection });
		}
		const direct = new Set(missing.filter(({ self }) => !self).map(({ id }) => id));
		for (const id of direct) followed.add(id);
		missing = rows
			.flatMap(({ id, collection, published }) =>
				findReferences(collections.get(collection)?.fields ?? {}, published?.data).filter(
					({ self }) => !self || direct.has(id)
				)
			)
			.filter(({ id, self }) => !found.has(id) || (!self && !followed.has(id)));
	}
	return found;
}

/** The live items that visitors can choose for relations, by their title. */
export async function loadOptions(
	db: Reader,
	collections: CollectionDefinition[]
): Promise<Map<string, RelatedOption[]>> {
	return new Map(
		await Promise.all(
			collections.map(async ({ name, fields }) => {
				const titleField = findTitleField(fields);
				const rows = await db
					.select(live)
					.from(items)
					.where(isLive(name))
					.orderBy(titleField ? sql`lower(${savedText(titleField)})` : items.slug, items.id)
					.limit(MAX_OPTIONS);
				const options = rows.map(({ id, slug, published }) => ({
					id,
					slug,
					title: summarize(fields, published?.data ?? {}) ?? slug
				}));
				return [name, options] as const;
			})
		)
	);
}

/** Loads the items for lists on a page. `page` is for those that have more pages. */
export async function loadLists(
	db: Reader,
	config: CmsConfig,
	queries: ReadonlyMap<ListId, ItemsQuery>,
	page: number
): Promise<Map<ListId, ItemList<LiveItem>>> {
	const names = [...new Set([...queries.values()].map(({ collection }) => collection.name))];
	const templates = await getLiveTemplates(db, names);

	return new Map(
		await Promise.all(
			[...queries].map(async ([id, query]) => {
				return [id, await loadList(db, config, query, templates, page)] as const;
			})
		)
	);
}

async function loadList(
	db: Reader,
	config: CmsConfig,
	{ collection, perPage, paginated, orderBy, order, filters = [], search, exclude }: ItemsQuery,
	templates: ReadonlyMap<string, string>,
	page: number
): Promise<ItemList<LiveItem>> {
	const current = paginated ? page : 1;
	// Empty fields are saved as null or an empty text, and always go last.
	const key = orderBy
		? sql`nullif(nullif(${items.published} -> 'data' -> ${orderBy}::text, 'null'), '""')`
		: sql`${items.publishedAt}`;
	const filter = and(
		isLive(collection.name),
		...filters.map((filter) => passesFilter(filter)),
		search && contains(search.text, ...search.keys.map((key) => savedText(key))),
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
	const paths = await getItemPaths(
		db,
		config,
		rows.map((row) => toAddressed({ ...row, collection: collection.name })),
		templates
	);
	const total = count ?? rows.length;

	return {
		items: rows.map((row, index) => toLiveItem(row, paths[index])),
		total,
		perPage,
		page: current,
		pageCount: Math.max(1, Math.ceil(total / perPage))
	};
}

const toAddressed = ({
	collection,
	slug,
	published
}: Pick<typeof items.$inferSelect, 'collection' | 'slug' | 'published'>) => ({
	collection,
	slug,
	data: published?.data
});

export function toLiveItem(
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
