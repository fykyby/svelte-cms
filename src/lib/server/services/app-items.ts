import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import * as v from 'valibot';
import type { CmsConfig } from '../../core/config.js';
import {
	ContentError,
	readDraftItem,
	requireCollection,
	type StoredItem
} from '../../core/content.js';
import type { CollectionDefinition } from '../../core/definitions.js';
import { isId, type Fields } from '../../core/fields.js';
import { readFilters, resolveFilters, type ListFilter } from '../../core/filters.js';
import {
	findTitleField,
	type ItemList,
	type ItemsQuery,
	type ItemValues,
	type LiveItem
} from '../../core/items.js';
import type { PageStatus } from '../../core/page-settings.js';
import { createSlugId, findSlugProblem, toSlug } from '../../core/slugs.js';
import type { Database } from '../db/index.js';
import { items } from '../db/schema.js';
import { SlugError } from './errors.js';
import { getItemPaths, getTemplates } from './item-paths.js';
import { checkRelations, preparePublished } from './item-relations.js';
import { itemStatus, type ItemService } from './items.js';
import { loadLists, toLiveItem } from './live-items.js';
import type { MediaService } from './media.js';
import { createItemReader } from './shown-items.js';
import type { ContentVersion } from './version.js';

export type AppItemService = ReturnType<typeof createAppItemService>;

/**
 * What code can put in an item: what an editor would. Relations, files and images are the ids of
 * what they point to.
 */
export type ItemInput<F extends Fields> = { [Key in keyof F]?: ReturnType<F[Key]['read']> };

/** An item as components get it, with what only code needs to know. */
export type AppItem<F extends Fields> = Omit<ItemValues<F>, 'publishedAt'> & {
	/** When it first went live. Undefined if it isn't live. */
	publishedAt: Date | undefined;
	createdAt: Date;
	status: PageStatus;
};

export interface ReadOptions {
	/** Reads what is live, unless this is `draft`. Drafts must never be sent to visitors. */
	version?: ContentVersion;
}

export interface ListOptions<F extends Fields> extends ReadOptions {
	/** Which part of the list. Anything that isn't a page number is the first one. */
	page?: number;
	/** Defaults to 12. */
	perPage?: number;
	/** The field to sort by. Defaults to when the items first went live. */
	orderBy?: keyof F & string;
	/** Defaults to `desc`: the newest, latest or highest first. */
	order?: 'asc' | 'desc';
	/** Items have to pass all of them, like `{ field: 'category', is: 'is', value: id }`. */
	filters?: ListFilter[];
	/** One of the fields has to contain the text. */
	search?: { text: string; fields: (keyof F & string)[] };
}

export interface CreateOptions {
	/** The last part of its address. Made from the title or at random, as the collection says. */
	slug?: string;
	/** Makes it live at once, which needs all required fields. Otherwise it is a draft. */
	publish?: boolean;
}

export interface UpdateOptions {
	/** Also changes what is live, if the item is. Otherwise only the draft changes. */
	live?: boolean;
}

const DEFAULT_PER_PAGE = 12;

/**
 * Items for the app's own code. Unlike the service for the admin panel, it only finds items of the
 * collection that was asked for, as ids can come from visitors, and refuses values with mistakes.
 * Checks no permissions.
 */
export function createAppItemService(
	db: Database,
	config: CmsConfig,
	media: Pick<MediaService, 'getFiles'>,
	service: Pick<ItemService, 'delete' | 'move' | 'publish' | 'unpublish'>
) {
	return {
		async list<F extends Fields>(
			collection: CollectionDefinition<F>,
			options: ListOptions<F> = {}
		): Promise<ItemList<AppItem<F>>> {
			const definition = requireCollection(config, collection.name);
			const { version = 'published' } = options;
			const query = toQuery(config, definition, options);
			const page = Number.isInteger(options.page) ? Math.max(1, options.page ?? 1) : 1;
			const list = (await loadLists(db, config, new Map([['list', query]]), page, version)).get(
				'list'
			);
			if (!list) throw new Error('Loading the items returned nothing');
			return { ...list, items: await showAll<F>(definition, list.items, version) };
		},

		/** Undefined if the collection has no such item, or it isn't live. */
		async get<F extends Fields>(
			collection: CollectionDefinition<F>,
			by: string | { slug: string },
			{ version = 'published' }: ReadOptions = {}
		): Promise<AppItem<F> | undefined> {
			const definition = requireCollection(config, collection.name);
			if (typeof by === 'string' && !isId(by)) return;
			const [row] = await db
				.select({
					id: items.id,
					slug: items.slug,
					publishedAt: items.publishedAt,
					content: items[version]
				})
				.from(items)
				.where(
					and(
						eq(items.collection, definition.name),
						typeof by === 'string' ? eq(items.id, by) : eq(items.slug, by.slug),
						isNotNull(items[version])
					)
				);
			if (!row) return;

			const templates = await getTemplates(db, [definition.name], version);
			const address = { collection: definition.name, slug: row.slug, data: row.content?.data };
			const [path] = await getItemPaths(db, config, [address], templates, version);
			return (await showAll<F>(definition, [toLiveItem(row, path)], version))[0];
		},

		/** Adds an item. Throws a `ContentError` if a value is wrong. */
		async create<F extends Fields>(
			collection: CollectionDefinition<F>,
			input: ItemInput<F>,
			{ slug, publish = false }: CreateOptions = {}
		): Promise<{ id: string; slug: string }> {
			const definition = requireCollection(config, collection.name);
			const { name } = definition;
			const values = checkValues(definition, input);
			const draft = readDraftItem(config, name, values);

			return db.transaction(async (tx) => {
				const saved = await insert(tx, slug === undefined ? suggest(definition, values) : [slug]);
				if (!saved) throw new SlugError(`There is already an item at "${slug}"`);
				if (publish) {
					const item = { id: saved.id, collection: name, draft, publishedAt: null };
					await tx
						.update(items)
						.set(await preparePublished(tx, config, item))
						.where(eq(items.id, saved.id));
				}
				return saved;
			});

			/** Uses the first slug that isn't taken. */
			async function insert(tx: Pick<Database, 'insert'>, slugs: string[]) {
				for (const slug of slugs) {
					const problem = findSlugProblem(slug);
					if (problem) throw new SlugError(problem);
					const [saved] = await tx
						.insert(items)
						.values({ collection: name, slug, draft })
						.onConflictDoNothing({ target: [items.collection, items.slug] })
						.returning({ id: items.id, slug: items.slug });
					if (saved) return saved;
				}
			}
		},

		/**
		 * Changes only the given fields. Whatever else an editor saved in the draft stays, and doesn't
		 * go live. False if the collection has no such item.
		 */
		async update<F extends Fields>(
			collection: CollectionDefinition<F>,
			id: string,
			input: ItemInput<F>,
			{ live = false }: UpdateOptions = {}
		): Promise<boolean> {
			const definition = requireCollection(config, collection.name);
			const { name } = definition;
			const changes = checkValues(definition, input);
			if (!isId(id)) return false;

			return db.transaction(async (tx) => {
				const [item] = await tx
					.select({ draft: items.draft, published: items.published, revision: items.revision })
					.from(items)
					.where(and(eq(items.id, id), eq(items.collection, name)))
					.for('update');
				if (!item) return false;

				const change = ({ data }: StoredItem) =>
					readDraftItem(config, name, { ...data, ...changes });
				const published = live && item.published ? change(item.published) : undefined;
				if (published) {
					const target = { id, collection: name, data: published.data };
					await checkRelations(tx, config, target, 'published');
				}
				await tx
					.update(items)
					.set({
						draft: change(item.draft),
						// Editors who have the item open get the changes, instead of overwriting them.
						revision: item.revision + 1,
						revisedBy: null,
						...(published ? { published, publishedChangedAt: new Date() } : {})
					})
					.where(eq(items.id, id));
				return true;
			});
		},

		/** Makes the draft live. Throws a `ContentError` if anything in it is wrong. */
		publish: (collection: CollectionDefinition, id: string): Promise<boolean> =>
			ifFound(collection, id, () => service.publish(id)),

		/** Takes the item offline. Its draft stays. */
		unpublish: (collection: CollectionDefinition, id: string): Promise<boolean> =>
			ifFound(collection, id, () => service.unpublish(id)),

		/** Changes the slug, and with it the address, at once. */
		move: (collection: CollectionDefinition, id: string, slug: string): Promise<boolean> =>
			ifFound(collection, id, () => service.move(id, slug)),

		/** Removes the item for good. */
		delete: (collection: CollectionDefinition, id: string): Promise<boolean> =>
			ifFound(collection, id, () => service.delete(id))
	};

	/** Does something with an item, unless the collection has no such item. */
	async function ifFound(
		{ name }: CollectionDefinition,
		id: string,
		change: () => Promise<unknown>
	): Promise<boolean> {
		requireCollection(config, name);
		if (!isId(id)) return false;
		const [item] = await db
			.select({ id: items.id })
			.from(items)
			.where(and(eq(items.id, id), eq(items.collection, name)));
		if (item) await change();
		return !!item;
	}

	async function showAll<F extends Fields>(
		collection: CollectionDefinition,
		found: LiveItem[],
		version: ContentVersion
	): Promise<AppItem<F>[]> {
		if (!found.length) return [];
		const [show, rows] = await Promise.all([
			createItemReader(db, config, media, collection, found, version),
			db
				.select({
					id: items.id,
					createdAt: items.createdAt,
					publishedAt: items.publishedAt,
					status: itemStatus
				})
				.from(items)
				.where(
					inArray(
						items.id,
						found.map(({ id }) => id)
					)
				)
		]);
		const infos = new Map(rows.map(({ id, ...info }) => [id, info]));
		return found.flatMap((item) => {
			const info = infos.get(item.id);
			// It can be deleted in the meantime.
			if (!info) return [];
			const { createdAt, publishedAt, status } = info;
			// Once in the config, the exact types of the fields are no longer known.
			const shown = { ...show(item), createdAt, publishedAt: publishedAt ?? undefined, status };
			return [shown as unknown as AppItem<F>];
		});
	}
}

/** Unlike the filters of editors, one that doesn't work isn't ignored: the list would have more in it. */
function toQuery<F extends Fields>(
	config: CmsConfig,
	collection: CollectionDefinition,
	{ perPage = DEFAULT_PER_PAGE, orderBy, order = 'desc', filters = [], search }: ListOptions<F>
): ItemsQuery {
	const { label, fields } = collection;
	const searched = search?.fields ?? [];
	for (const key of [...(orderBy === undefined ? [] : [orderBy]), ...searched]) {
		if (!Object.hasOwn(fields, key)) throw new ContentError(`${label} have no field "${key}"`);
	}
	const resolved = filters.map((filter) => {
		const [ready] = resolveFilters(
			config,
			collection,
			readFilters(collection, undefined, [filter]),
			undefined
		);
		if (!ready) {
			throw new ContentError(`${label} can't be filtered by "${filter.field}" like this`);
		}
		return ready;
	});
	const text = search?.text.trim();

	return {
		collection,
		fields,
		perPage,
		paginated: true,
		orderBy,
		order,
		filters: resolved,
		...(text && searched.length ? { search: { text, keys: searched } } : {})
	};
}

/** Refuses fields that don't exist and values with mistakes. Fields without a value are left out. */
function checkValues(
	{ itemLabel, fields }: CollectionDefinition,
	input: Record<string, unknown>
): Record<string, unknown> {
	const problems: string[] = [];
	const values = Object.entries(input).flatMap(([key, value]) => {
		if (value === undefined) return [];
		const field = Object.hasOwn(fields, key) ? fields[key] : undefined;
		const result = field && v.safeParse(field.schema, value);
		if (result?.success) return [[key, result.output] as const];

		const issues = result?.issues.map((issue) => {
			const path = v.getDotPath(issue);
			return `${path === null ? key : `${key}.${path}`}: ${issue.message}`;
		});
		problems.push(...(issues ?? [`${key}: there is no such field`]));
		return [];
	});
	if (problems.length) {
		throw new ContentError(`${itemLabel} is not valid. ${problems.join('; ')}`);
	}
	return Object.fromEntries(values);
}

/** Slugs to try for a new item. */
function suggest(collection: CollectionDefinition, values: Record<string, unknown>): string[] {
	const titleField = findTitleField(collection.fields);
	const title = titleField && collection.slug === 'title' ? values[titleField] : undefined;
	const slug = typeof title === 'string' ? toSlug(title) : '';
	const ids = [createSlugId(), createSlugId(), createSlugId()];
	return slug && !findSlugProblem(slug) ? [slug, ...ids.map((id) => `${slug}-${id}`)] : ids;
}
