import { and, eq, inArray, isNotNull, or } from 'drizzle-orm';
import { findCollection, type CmsConfig } from '../../core/config.js';
import type { CollectionDefinition } from '../../core/definitions.js';
import { isRecord } from '../../core/guards.js';
import {
	compareTemplatePaths,
	fillTemplatePath,
	findPathRelations,
	matchTemplatePath
} from '../../core/item-paths.js';
import type { Database } from '../db/index.js';
import { items, pages } from '../db/schema.js';

type Reader = Pick<Database, 'select'>;

/** What the address of an item comes from. */
export interface AddressedItem {
	collection: string;
	slug: string;
	/** Its live content, or its draft if it was never published. */
	data: unknown;
}

/** The paths of the live pages for these collections, or for all, like `/posts/[slug]`. */
export async function getLiveTemplates(db: Reader, names?: string[]): Promise<Map<string, string>> {
	if (names && !names.length) return new Map();
	const rows = await db
		.select({ collection: pages.collection, path: pages.path })
		.from(pages)
		.where(
			and(
				names ? inArray(pages.collection, names) : isNotNull(pages.collection),
				isNotNull(pages.published)
			)
		);
	return new Map(rows.flatMap(({ collection, path }) => (collection ? [[collection, path]] : [])));
}

/**
 * The addresses of items, in the same order. `templates` has the paths of the pages for their
 * collections. An item has no address without such a page, or if an item that is part of the address
 * isn't live.
 */
export async function getItemPaths(
	db: Reader,
	config: CmsConfig,
	rows: AddressedItem[],
	templates: ReadonlyMap<string, string>
): Promise<(string | undefined)[]> {
	/** The live items that are part of an address, by their id. */
	const found = new Map<string, AddressedItem>();
	const wanted = rows.map((item) => {
		const template = templates.get(item.collection);
		const relations = findPathRelations(template ?? '').map((name) => ({
			name,
			keys: name.split('.')
		}));
		return { item, template, relations };
	});

	/** Follows relations from an item, as far as what they lead to was loaded. */
	const follow = (item: AddressedItem, keys: string[]) =>
		keys.reduce<AddressedItem | undefined>((from, key) => {
			const target = from && findTarget(config, from, key);
			const next = target && found.get(target.id);
			return next?.collection === target?.collection ? next : undefined;
		}, item);

	const steps = Math.max(
		0,
		...wanted.flatMap(({ relations }) => relations.map(({ keys }) => keys.length))
	);
	for (let step = 0; step < steps; step++) {
		const ids = wanted.flatMap(({ item, relations }) =>
			relations.flatMap(({ keys }) => {
				const from = follow(item, keys.slice(0, step));
				const key = keys[step];
				const target = from && key !== undefined && findTarget(config, from, key);
				return target && !found.has(target.id) ? [target.id] : [];
			})
		);
		if (!ids.length) continue;

		const loaded = await db
			.select({
				id: items.id,
				collection: items.collection,
				slug: items.slug,
				published: items.published
			})
			.from(items)
			.where(and(inArray(items.id, [...new Set(ids)]), isNotNull(items.published)));
		for (const { id, collection, slug, published } of loaded) {
			found.set(id, { collection, slug, data: published?.data });
		}
	}

	return wanted.map(({ item, template, relations }) => {
		if (template === undefined) return;
		const values = new Map([['slug', item.slug]]);
		for (const { name, keys } of relations) {
			const slug = follow(item, keys)?.slug;
			if (slug !== undefined) values.set(name, slug);
		}
		return fillTemplatePath(template, values);
	});
}

/** What a relation of an item points to. */
function findTarget(
	config: CmsConfig,
	{ collection, data }: AddressedItem,
	key: string
): { id: string; collection: string } | undefined {
	const fields = findCollection(config, collection)?.fields ?? {};
	const field = Object.hasOwn(fields, key) ? fields[key] : undefined;
	if (field?.kind !== 'relation' || !isRecord(data)) return;
	const id = field.read(data[key]);
	return id ? { id, collection: field.collection.name } : undefined;
}

/** A live item that an address may be for. */
export interface ItemMatch {
	/** The address that was looked up. */
	asked: string;
	/** Where the item is. If it isn't at `asked`, it moved, or another one there is meant. */
	path: string | undefined;
	collection: CollectionDefinition;
	item: Pick<typeof items.$inferSelect, 'id' | 'slug' | 'publishedAt' | 'published'>;
}

/**
 * The live items whose slug is in these addresses, at the place where the page of their collection
 * has it. The best match for an address comes first.
 */
export async function matchItems(
	db: Reader,
	config: CmsConfig,
	paths: string[]
): Promise<ItemMatch[]> {
	const templates = await getLiveTemplates(db);
	const sorted = [...templates].sort(([, a], [, b]) => compareTemplatePaths(a, b));
	const candidates = paths.flatMap((asked) =>
		sorted.flatMap(([name, template]) => {
			const slug = matchTemplatePath(asked, template)?.get('slug');
			const collection = findCollection(config, name);
			return slug !== undefined && collection ? [{ asked, collection, slug }] : [];
		})
	);
	if (!candidates.length) return [];

	const rows = await db
		.select({
			id: items.id,
			collection: items.collection,
			slug: items.slug,
			publishedAt: items.publishedAt,
			published: items.published
		})
		.from(items)
		.where(
			and(
				isNotNull(items.published),
				or(
					...candidates.map(({ collection, slug }) =>
						and(eq(items.collection, collection.name), eq(items.slug, slug))
					)
				)
			)
		);
	const itemPaths = await getItemPaths(
		db,
		config,
		rows.map(({ collection, slug, published }) => ({ collection, slug, data: published?.data })),
		templates
	);

	return candidates.flatMap(({ asked, collection, slug }) => {
		const index = rows.findIndex((row) => row.collection === collection.name && row.slug === slug);
		const item = rows[index];
		return item ? [{ asked, path: itemPaths[index], collection, item }] : [];
	});
}

/** Those of the paths where visitors find an item. */
export async function findItemPaths(
	db: Reader,
	config: CmsConfig,
	paths: string[]
): Promise<Set<string>> {
	const matches = await matchItems(db, config, paths);
	return new Set(matches.filter(({ asked, path }) => asked === path).map(({ asked }) => asked));
}
