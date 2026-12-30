import { and, eq, inArray, isNotNull, ne, sql, type SQL } from 'drizzle-orm';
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
import { fillTemplatePath } from '../../core/slugs.js';
import type { RelatedOption } from '../../core/visitors.js';
import type { Database } from '../db/index.js';
import { contains } from '../search.js';
import { items, pages } from '../db/schema.js';
import { passesFilter, savedText } from './item-filters.js';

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

/**
 * Loads the live items that others point to, and those that these point to themselves. Relations in
 * the same collection are only followed once, just like where they are shown, as posts can point to
 * each other in a circle.
 */
export async function loadRelated(
	db: Reader,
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

		for (const row of rows) {
			const item = toLiveItem(row, toUrl(templates.get(row.collection), row.slug));
			found.set(row.id, { ...item, collection: row.collection });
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
	const total = count ?? rows.length;

	return {
		items: rows.map((row) => toLiveItem(row, toUrl(template, row.slug))),
		total,
		perPage,
		page: current,
		pageCount: Math.max(1, Math.ceil(total / perPage))
	};
}

const toUrl = (template: string | undefined, slug: string) =>
	template === undefined ? undefined : fillTemplatePath(template, slug);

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
