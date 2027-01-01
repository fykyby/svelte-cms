import { and, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import type { CmsConfig } from '../../core/config.js';
import type { CollectionDefinition } from '../../core/definitions.js';
import { isItemDate } from '../../core/item-lists.js';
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
import {
	foundColumns,
	getItemPaths,
	getTemplates,
	getUpdatedAt,
	type AddressedItem,
	type FoundItem
} from './item-paths.js';
import type { ContentVersion } from './version.js';

type Reader = Pick<Database, 'select' | '$count'>;

/** Visitors choose from a menu, which is no use with more options. */
const MAX_OPTIONS = 100;

const isIn = (collection: string, version: ContentVersion) =>
	and(eq(items.collection, collection), isNotNull(items[version]));

/**
 * Loads the items that others point to, and those that these point to themselves. Relations in
 * the same collection are only followed once, just like where they are shown, as posts can point to
 * each other in a circle.
 */
export async function loadRelated(
	db: Reader,
	config: CmsConfig,
	references: Reference[],
	version: ContentVersion
): Promise<Map<string, RelatedItem>> {
	const found = new Map<string, RelatedItem>();
	/** Those of which all relations were followed. */
	const followed = new Set<string>();
	let missing = references;

	// Other collections can only be ones that were defined before, so this always ends.
	while (missing.length) {
		const collections = new Map(missing.map(({ collection }) => [collection.name, collection]));
		const ids = [...new Set(missing.map(({ id }) => id))];
		const select = async (isPrivate: boolean) => {
			const names = [...collections.values()]
				.filter((collection) => collection.private === isPrivate)
				.map(({ name }) => name);
			if (!names.length) return [];
			const saved = isPrivate ? 'draft' : version;
			return db
				.select({ ...foundColumns(saved), collection: items.collection })
				.from(items)
				.where(
					and(inArray(items.id, ids), inArray(items.collection, names), isNotNull(items[saved]))
				);
		};
		const [selected, templates] = await Promise.all([
			Promise.all([select(false), select(true)]),
			getTemplates(db, [...collections.keys()], version)
		]);
		const rows = selected.flat();

		const paths = await getItemPaths(db, config, rows.map(toAddressed), templates, version);
		for (const [index, row] of rows.entries()) {
			found.set(row.id, { ...toLiveItem(row, paths[index]), collection: row.collection });
		}
		const direct = new Set(missing.filter(({ self }) => !self).map(({ id }) => id));
		for (const id of direct) followed.add(id);
		missing = rows
			.flatMap(({ id, collection, content }) =>
				findReferences(collections.get(collection)?.fields ?? {}, content?.data).filter(
					({ self }) => !self || direct.has(id)
				)
			)
			.filter(({ id, self }) => !found.has(id) || (!self && !followed.has(id)));
	}
	return found;
}

/** The items that visitors can choose for relations, by their title. */
export async function loadOptions(
	db: Reader,
	collections: CollectionDefinition[],
	version: ContentVersion
): Promise<Map<string, RelatedOption[]>> {
	return new Map(
		await Promise.all(
			collections.map(async ({ name, fields }) => {
				const titleField = findTitleField(fields);
				const rows = await db
					.select(foundColumns(version))
					.from(items)
					.where(isIn(name, version))
					.orderBy(
						titleField ? sql`lower(${savedText(titleField, items[version])})` : items.slug,
						items.id
					)
					.limit(MAX_OPTIONS);
				const options = rows.map(({ id, slug, content }) => ({
					id,
					slug,
					title: summarize(fields, content?.data ?? {}) ?? slug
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
	page: number,
	version: ContentVersion
): Promise<Map<ListId, ItemList<LiveItem>>> {
	const names = [...new Set([...queries.values()].map(({ collection }) => collection.name))];
	const templates = await getTemplates(db, names, version);

	return new Map(
		await Promise.all(
			[...queries].map(async ([id, query]) => {
				return [id, await loadList(db, config, query, templates, page, version)] as const;
			})
		)
	);
}

async function loadList(
	db: Reader,
	config: CmsConfig,
	{
		collection,
		perPage,
		paginated,
		orderBy = 'createdAt',
		order,
		filters = [],
		search,
		exclude,
		owner
	}: ItemsQuery,
	templates: ReadonlyMap<string, string>,
	page: number,
	version: ContentVersion
): Promise<ItemList<LiveItem>> {
	const current = paginated ? page : 1;
	const saved = items[version];
	const dates = { createdAt: items.createdAt, updatedAt: getUpdatedAt(version) };
	// Empty fields are saved as null or an empty text, and always go last.
	const key = isItemDate(orderBy)
		? dates[orderBy]
		: sql`nullif(nullif(${saved} -> 'data' -> ${orderBy}::text, 'null'), '""')`;
	const filter = and(
		isIn(collection.name, version),
		...filters.map((filter) => passesFilter(filter, saved)),
		search && contains(search.text, ...search.keys.map((key) => savedText(key, saved))),
		exclude === undefined ? undefined : ne(items.id, exclude),
		owner === undefined ? undefined : eq(items.owner, owner)
	);
	const direction = order === 'asc' ? sql`asc` : sql`desc`;

	const [rows, count] = await Promise.all([
		db
			.select(foundColumns(version))
			.from(items)
			.where(filter)
			.orderBy(
				sql`${key} ${direction} nulls last`,
				// The id keeps items with equal values from moving between pages.
				items.id
			)
			.limit(perPage)
			.offset((current - 1) * perPage),
		paginated ? db.$count(items, filter) : undefined
	]);
	const paths = await getItemPaths(
		db,
		config,
		rows.map((row) => toAddressed({ ...row, collection: collection.name })),
		templates,
		version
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
	content
}: FoundItem & { collection: string }): AddressedItem => ({
	collection,
	slug,
	data: content?.data
});

export function toLiveItem(
	{ content, publishedAt, ...item }: FoundItem,
	url: string | undefined
): LiveItem {
	// Only a draft that never went live has no date, and would get the current one.
	return { ...item, url, publishedAt: publishedAt ?? new Date(), data: content?.data ?? {} };
}
