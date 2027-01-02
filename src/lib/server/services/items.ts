import { and, asc, desc, eq, inArray, isNotNull, ne, sql, type SQL } from 'drizzle-orm';
import { m } from '../../paraglide/messages.js';
import { getItemNoun, getItemLabel, getLabel } from '../../core/labels.js';
import type {
	CollectionSummary,
	ItemDraft,
	ItemRow,
	ItemSummary,
	ListItemsQuery,
	RelateItemsInput
} from '../../core/collections.js';
import { findCollection, type CmsConfig } from '../../core/config.js';
import {
	ContentError,
	readDraftItem,
	requireCollection,
	type StoredItem
} from '../../core/content.js';
import type { CollectionDefinition } from '../../core/definitions.js';
import { findMediaIds, summarize } from '../../core/fields.js';
import {
	findColumnIds,
	findColumns,
	findColumnLinks,
	getColumnSort,
	readColumns,
	resolveListFilters,
	type RelatedTitle
} from '../../core/item-lists.js';
import { findTitleField } from '../../core/items.js';
import { isSame } from '../../core/merge.js';
import type { PageStatus } from '../../core/page-settings.js';
import type { Paginated } from '../../core/pagination.js';
import {
	changeRelation,
	findReferences,
	findRelations,
	isRelation,
	omitUnique,
	readIds
} from '../../core/relations.js';
import type { DraftResult } from '../../core/revisions.js';
import { findSlugProblem } from '../../core/slugs.js';
import type { Usage } from '../../core/usage.js';
import type { GuardedCollection } from '../../core/permissions.js';
import type { Database } from '../db/index.js';
import { items, pages, user } from '../db/schema.js';
import { paginate } from '../pagination.js';
import { contains } from '../search.js';
import { sortBy, statusRank } from '../sorting.js';
import { isUniqueViolation, notLive, SlugError } from './errors.js';
import { draftSortKey, passesFilter, pointsTo, savedText } from './item-filters.js';
import { getItemPaths, getTemplates, getUpdatedAt } from './item-paths.js';
import { checkItem, checkUnique, pointsToItself, preparePublished } from './item-relations.js';
import type { MediaService } from './media.js';
import { findItemPreview } from './preview-targets.js';
import { getLinkTargets } from './links.js';
import { findUsage, type IsVisible } from './usage.js';

export type ItemService = ReturnType<typeof createItemService>;

type Reader = Pick<Database, 'select'>;

export const itemStatus = sql<PageStatus>`case
	when ${items.published} is null then 'draft'
	when ${items.published} = ${items.draft} then 'published'
	else 'changed'
end`;

const columnsOf = {
	id: items.id,
	collection: items.collection,
	slug: items.slug,
	draft: items.draft,
	/** What its address comes from: the live version, if there is one. */
	current: sql`coalesce(${items.published}, ${items.draft})`.mapWith(items.draft),
	status: itemStatus,
	createdAt: items.createdAt,
	updatedAt: items.updatedAt
};

type ItemChanges = Omit<Partial<typeof items.$inferInsert>, 'revision'> & { revision?: SQL };

/** For everything that changes the content of a draft. `by` is the id of the user. */
const revise = (by?: string) => ({ revision: sql`${items.revision} + 1`, revisedBy: by ?? null });

interface Row {
	id: string;
	collection: string;
	slug: string;
	draft: StoredItem;
	current: StoredItem;
	status: PageStatus;
	createdAt: Date;
	updatedAt: Date;
}

/** Whether an item goes before the others in a list. */
function matchFirst(
	collection: CollectionDefinition | undefined,
	first: ListItemsQuery['first']
): SQL | undefined {
	if (!first) return;
	if ('ids' in first) return first.ids.length ? inArray(items.id, first.ids) : undefined;

	const found = findRelations(collection?.fields ?? {}).find(({ path }) => path === first.path);
	return found && pointsTo(found.path, found.field, [first.id], items.draft);
}

/** Refuses what editors can't do in a read-only collection. The app's code has a service of its own. */
function requireEditable(config: CmsConfig, name: string): CollectionDefinition {
	const collection = requireCollection(config, name);
	if (collection.readOnly) {
		throw new ContentError(m.can_only_be_viewed_or_deleted({ label: getLabel(collection) }));
	}
	return collection;
}

export function createItemService(
	db: Database,
	config: CmsConfig,
	media?: Pick<MediaService, 'deleteUploads'>
) {
	/** What decides who can use a collection. One that isn't in the config counts as private. */
	const getGuarded = (name: string): GuardedCollection =>
		findCollection(config, name) ?? { name, private: true };

	return {
		getGuarded,

		/** The collections of these items. */
		async findGuarded(ids: string[]): Promise<GuardedCollection[]> {
			const rows = await db
				.selectDistinct({ name: items.collection })
				.from(items)
				.where(inArray(items.id, ids));
			return rows.map(({ name }) => getGuarded(name));
		},

		/** The collections in the order of the config, as far as someone can see them. */
		async listCollections(isVisible: IsVisible): Promise<CollectionSummary[]> {
			const [counts, templates] = await Promise.all([
				db
					.select({ name: items.collection, count: sql<number>`count(*)::int` })
					.from(items)
					.groupBy(items.collection),
				db.select({ name: pages.collection, path: pages.path }).from(pages)
			]);
			const byName = new Map(counts.map(({ name, count }) => [name, count]));

			return (config.collections ?? []).filter(isVisible).map((collection) => ({
				name: collection.name,
				label: getLabel(collection),
				isPrivate: collection.private,
				items: byName.get(collection.name) ?? 0,
				path: templates.find((page) => page.name === collection.name)?.path ?? null
			}));
		},

		/**
		 * A collection's items as their drafts are. Searches their first text field and slug.
		 */
		async list(
			name: string,
			{
				search,
				page,
				sort,
				status: only,
				filters,
				columns,
				takenFor,
				exclude,
				order,
				first
			}: ListItemsQuery
		): Promise<Paginated<ItemRow>> {
			const collection = findCollection(config, name);
			const titleField = collection && findTitleField(collection.fields);
			const filter = and(
				eq(items.collection, name),
				contains(search, items.slug, ...(titleField ? [savedText(titleField, items.draft)] : [])),
				only && eq(itemStatus, only),
				exclude === undefined ? undefined : ne(items.id, exclude),
				...(collection ? resolveListFilters(collection, filters) : []).map((filter) =>
					'empty' in filter
						? sql`coalesce(${items.draft} -> 'data' -> ${filter.empty}::text, 'null')
							in ('null', '""', '[]')`
						: passesFilter(filter, items.draft)
				)
			);
			const isFirst = matchFirst(collection, first);
			const title = titleField
				? sql`lower(coalesce(nullif(${savedText(titleField, items.draft)}, ''), ${items.slug}))`
				: sql`${items.slug}`;

			const columnKeys: Record<string, SQL> = {};
			for (const key of collection ? findColumns(collection) : []) {
				const field = collection?.fields[key];
				const name = collection && getColumnSort(collection, key);
				if (field && name) columnKeys[name] = draftSortKey(key, field);
			}

			return paginate(page, db.$count(items, filter), async ({ limit, offset }) => {
				const rows = await db
					.select({ ...columnsOf, isFirst: sql<boolean>`${isFirst ?? sql`false`}` })
					.from(items)
					.where(filter)
					.orderBy(
						// Postgres can't sort by a constant.
						...(isFirst ? [desc(isFirst)] : []),
						...sortBy(sort, {
							...columnKeys,
							title,
							slug: items.slug,
							status: statusRank(itemStatus),
							created: items.createdAt,
							updated: items.updatedAt
						}),
						...{
							newest: [desc(items.createdAt)],
							oldest: [asc(items.createdAt)],
							title: [asc(title)],
							'title-desc': [desc(title)]
						}[order],
						// The id keeps items with equal values from moving between pages.
						order === 'oldest' ? asc(items.id) : desc(items.id)
					)
					.limit(limit)
					.offset(offset);
				const links = collection
					? rows.flatMap(({ draft }) => findColumnLinks(collection, columns, draft.data))
					: [];
				const [summaries, titles, targets, taken] = await Promise.all([
					toSummaries(rows),
					getTitles(
						collection
							? rows.flatMap(({ draft }) => findColumnIds(collection, columns, draft.data))
							: []
					),
					getLinkTargets(db, config, links),
					findTaken(
						takenFor,
						rows.map(({ id }) => id)
					)
				]);
				const paths = new Map([...targets].map(([link, { path }]) => [link, path ?? '']));
				return rows.map((row, index) => ({
					...(summaries[index] ?? toSummary(row)),
					values: collection ? readColumns(collection, columns, row.draft.data, titles, paths) : {},
					takenBy: taken.get(row.id),
					isFirst: row.isFirst
				}));
			});
		},

		/** What is needed to show that something points to these items. */
		async getSummaries(ids: string[]): Promise<ItemSummary[]> {
			if (!ids.length) return [];
			const rows = await db.select(columnsOf).from(items).where(inArray(items.id, ids));
			return toSummaries(rows);
		},

		/** What points to these items: other items, and pages that filter a list by them. */
		findUsage: (ids: string[], isVisible?: IsVisible): Promise<Usage> =>
			findUsage(db, config, ids, { isVisible }),

		/** An item's draft, to edit it. */
		async getDraft(id: string): Promise<ItemDraft | undefined> {
			const [row] = await db
				.select({
					...columnsOf,
					revision: items.revision,
					liveUpdatedAt: getUpdatedAt('published'),
					owner: { name: user.name, email: user.email }
				})
				.from(items)
				.leftJoin(user, eq(user.id, items.owner))
				.where(eq(items.id, id));
			const [summary] = row ? await toSummaries([row]) : [];
			if (!row || !summary) return;

			const { collection, slug, draft, revision, owner, status } = row;
			const liveUpdatedAt = status === 'draft' ? null : row.liveUpdatedAt;
			const { data } = draft;
			const preview = await findItemPreview(db, config, { collection, slug, data });
			return { ...summary, collection, liveUpdatedAt, owner, data, revision, preview };
		},

		/** Adds a draft. */
		async create(input: {
			collection: string;
			slug: string;
			/** For the first text field, if the collection has one. */
			title: string;
		}): Promise<string> {
			const { collection, slug, title } = input;
			const titleField = findTitleField(requireEditable(config, collection).fields);
			const data = titleField ? { [titleField]: title } : {};
			const [item] = await db
				.insert(items)
				.values({
					collection,
					slug: checkSlug(slug),
					draft: readDraftItem(config, collection, data)
				})
				.onConflictDoNothing({ target: [items.collection, items.slug] })
				.returning({ id: items.id });

			if (!item) throw slugTaken(slug);
			return item.id;
		},

		/**
		 * Adds a draft with the content of another item's draft, mistakes included. Relations that can
		 * point to an item only once are left empty.
		 */
		async duplicate(
			id: string,
			{
				slug,
				title
			}: {
				slug: string;
				/** For the first text field, if the collection has one. */
				title: string;
			}
		): Promise<string> {
			const [source] = await db
				.select({ collection: items.collection, draft: items.draft })
				.from(items)
				.where(eq(items.id, id));
			if (!source) throw gone();

			const { collection, draft } = source;
			const { fields } = requireEditable(config, collection);
			const titleField = findTitleField(fields);
			const data = {
				...omitUnique(fields, draft.data),
				...(titleField ? { [titleField]: title } : {})
			};
			const [item] = await db
				.insert(items)
				.values({ collection, slug: checkSlug(slug), draft: { ...draft, data } })
				.onConflictDoNothing({ target: [items.collection, items.slug] })
				.returning({ id: items.id });

			if (!item) throw slugTaken(slug);
			return item.id;
		},

		/** Creates the item with a slug, or replaces its draft. The live site doesn't change. */
		async putDraft(
			collection: string,
			slug: string,
			data: Record<string, unknown>
		): Promise<string> {
			const draft = readDraftItem(config, collection, data);
			const [item] = await db
				.insert(items)
				.values({ collection, slug: checkSlug(slug), draft })
				.onConflictDoUpdate({
					target: [items.collection, items.slug],
					set: { draft, ...revise(), updatedAt: new Date() }
				})
				.returning({ id: items.id });

			if (!item) throw new Error('Saving the item returned nothing');
			return item.id;
		},

		/** Changes the slug, and with it the path. Like a page's, it isn't part of the draft. */
		async move(id: string, slug: string, { onlyDrafts = false } = {}): Promise<void> {
			const [item] = await db
				.select({
					collection: items.collection,
					slug: items.slug,
					isLive: sql<boolean>`${items.published} is not null`
				})
				.from(items)
				.where(eq(items.id, id));
			if (!item) throw gone();
			requireEditable(config, item.collection);
			if (onlyDrafts && item.isLive && slug !== item.slug) {
				throw new SlugError(m.your_role_cant_change_the_address_of());
			}
			try {
				await update(id, { slug: checkSlug(slug) });
			} catch (error) {
				if (isUniqueViolation(error)) throw slugTaken(slug);
				throw error;
			}
		},

		/**
		 * Replaces the draft, mistakes included. The live site doesn't change. With a `revision`, only
		 * if it wasn't changed since. A private item has no other version, so there can't be any mistakes.
		 */
		async saveDraft(
			id: string,
			data: Record<string, unknown>,
			revision?: number,
			by?: string
		): Promise<DraftResult<Record<string, unknown>>> {
			return change(id, revision, async ({ collection }, tx) => {
				const { private: isPrivate } = requireEditable(config, collection);
				const content = readDraftItem(config, collection, data);
				const draft = isPrivate
					? await checkItem(tx, config, { id, collection, content }, 'draft')
					: content;
				return { draft, ...revise(by) };
			});
		},

		/**
		 * Makes the draft live, if nothing in it is wrong. With a `revision`, only if it wasn't changed
		 * since.
		 */
		async publish(id: string, revision?: number): Promise<DraftResult<Record<string, unknown>>> {
			return change(id, revision, (item, tx) => preparePublished(tx, config, { id, ...item }));
		},

		/**
		 * Makes the draft the same as the live version again. With a `revision`, only if it wasn't
		 * changed since.
		 */
		async discardDraft(
			id: string,
			revision?: number,
			by?: string
		): Promise<DraftResult<Record<string, unknown>>> {
			return change(id, revision, ({ draft, published }) => {
				if (!published) throw notLive();
				return { draft: published, ...(isSame(draft, published) ? {} : revise(by)) };
			});
		},

		/**
		 * Changes which items of a collection point to one, such as the posts of a category. That only
		 * changes the relation in their drafts, and with `live` also in what visitors see.
		 */
		async relate({ id, collection, path, changes }: RelateItemsInput, by?: string): Promise<void> {
			const definition = requireEditable(config, collection);
			const { fields } = definition;
			const field = Object.hasOwn(fields, path) ? fields[path] : undefined;
			if (!isRelation(field))
				throw new ContentError(m.have_no_relation({ label: getLabel(definition), path }));

			const { live } = changes;
			const add = new Set(changes.add);
			const ids = [...new Set([...add, ...changes.remove])];
			if (!ids.length) return;
			if (field.unique && add.size > 1) {
				throw new ContentError(m.choose_only_one({ itemNoun: getItemNoun(definition) }));
			}

			if (add.has(id)) throw pointsToItself({ path, field });

			await db.transaction(async (tx) => {
				// In the same order every time, so that two changes at once can't wait for each other.
				const rows = await tx
					.select()
					.from(items)
					.where(and(eq(items.collection, collection), inArray(items.id, ids)))
					.orderBy(items.id)
					.for('update');
				const [target] = await tx
					.select({ id: items.id })
					.from(items)
					.where(and(eq(items.id, id), eq(items.collection, field.collection.name)));
				if (!target) throw gone();

				if (add.size) {
					const own = { collection, ids: [id], except: ids };
					await checkUnique(tx, config, own, { path, field }, 'draft');
					if (live) await checkUnique(tx, config, own, { path, field }, 'published');
				}

				const relateContent = (content: StoredItem, chosen: boolean): StoredItem => {
					const value = changeRelation(field, content.data[path], id, chosen);
					if (!chosen && field.required && !readIds(field, value).length) {
						const title = summarize(fields, content.data) ?? getItemLabel(definition);
						const noun = getItemNoun(field.collection);
						throw new ContentError(m.needs_a_choose_another_one_there_instead({ title, noun }));
					}
					return { ...content, data: { ...content.data, [path]: value } };
				};
				for (const { id, draft, published } of rows) {
					const chosen = add.has(id);
					await tx
						.update(items)
						.set({
							draft: relateContent(draft, chosen),
							...revise(by),
							...(live && published
								? { published: relateContent(published, chosen), publishedChangedAt: new Date() }
								: {})
						})
						.where(eq(items.id, id));
				}
			});
		},

		/**
		 * Takes the item offline. What was live is gone, but the draft stays. Returns the path where
		 * visitors found it, if they did.
		 */
		async unpublish(id: string): Promise<string | undefined> {
			const path = await getLivePath(id);
			await update(id, { published: null, publishedAt: null, publishedChangedAt: null });
			return path;
		},

		/**
		 * Removes an item for good, live version included, and what visitors uploaded only for it. Returns
		 * the path where visitors found it, if they did.
		 */
		async delete(id: string): Promise<string | undefined> {
			const path = await getLivePath(id);
			const [deleted] = await db.delete(items).where(eq(items.id, id)).returning();
			const fields = deleted && findCollection(config, deleted.collection)?.fields;
			if (fields) {
				const { draft, published } = deleted;
				const files = [draft, published].flatMap((content) =>
					content ? findMediaIds(fields, content.data) : []
				);
				await media?.deleteUploads([...new Set(files)], { unused: true });
			}
			return path;
		}
	};

	/** Where visitors find an item. */
	async function getLivePath(id: string): Promise<string | undefined> {
		const [item] = await db
			.select({ collection: items.collection, slug: items.slug, content: items.published })
			.from(items)
			.where(and(eq(items.id, id), isNotNull(items.published)));
		if (!item) return;
		const { collection, slug, content } = item;
		const templates = await getTemplates(db, [collection]);
		const row = { collection, slug, data: content?.data };
		return (await getItemPaths(db, config, [row], templates))[0];
	}

	/** The titles of items, by their id. */
	async function getTitles(ids: string[]): Promise<Map<string, string>> {
		if (!ids.length) return new Map();
		const rows = await db
			.select(columnsOf)
			.from(items)
			.where(inArray(items.id, [...new Set(ids)]));
		return new Map(rows.map((row) => [row.id, toSummary(row).title]));
	}

	/** Which of these items another one already points to, and which one that is. */
	async function findTaken(
		relation: ListItemsQuery['takenFor'],
		ids: string[]
	): Promise<Map<string, RelatedTitle>> {
		const fields = relation && findCollection(config, relation.collection)?.fields;
		const found = findRelations(fields ?? {}).find(({ path }) => path === relation?.path);
		if (!relation || !fields || !found || !ids.length) return new Map();

		const rows = await db
			.select(columnsOf)
			.from(items)
			.where(
				and(
					eq(items.collection, relation.collection),
					pointsTo(found.path, found.field, ids, items.draft)
				)
			);
		return new Map(
			rows.flatMap((row) => {
				const { id, title } = toSummary(row);
				return findReferences(fields, row.draft.data)
					.filter(({ path }) => path === found.path)
					.map((reference) => [reference.id, { id, title }] as const);
			})
		);
	}

	/** Describes items with their addresses, in the same order. */
	async function toSummaries(rows: Row[]): Promise<ItemSummary[]> {
		const names = [...new Set(rows.map(({ collection }) => collection))];
		const templates = await getTemplates(db, names);
		const paths = await getItemPaths(
			db,
			config,
			rows.map(({ collection, slug, current }) => ({ collection, slug, data: current.data })),
			templates
		);
		return rows.map((row, index) => ({
			...toSummary(row),
			path: paths[index] ?? null,
			hasPage: templates.has(row.collection)
		}));
	}

	/** Describes an item without looking up its address. */
	function toSummary(row: Row): ItemSummary {
		const { id, collection, slug, draft, status, createdAt, updatedAt } = row;
		const fields = findCollection(config, collection)?.fields ?? {};
		return {
			id,
			slug,
			title: summarize(fields, draft.data) ?? slug,
			status,
			path: null,
			hasPage: false,
			createdAt,
			updatedAt
		};
	}

	async function change(
		id: string,
		revision: number | undefined,
		update: (
			item: Pick<typeof items.$inferSelect, 'collection' | 'draft' | 'published' | 'publishedAt'>,
			tx: Reader
		) => ItemChanges | Promise<ItemChanges>
	): Promise<DraftResult<Record<string, unknown>>> {
		return db.transaction(async (tx) => {
			const [item] = await tx
				.select({
					collection: items.collection,
					draft: items.draft,
					published: items.published,
					revision: items.revision,
					publishedAt: items.publishedAt
				})
				.from(items)
				.where(eq(items.id, id))
				.for('update');
			if (!item) throw gone();
			if (revision !== undefined && revision !== item.revision) {
				return { newer: { revision: item.revision, content: item.draft.data } };
			}

			const [changed] = await tx
				.update(items)
				.set(await update(item, tx))
				.where(eq(items.id, id))
				.returning({ revision: items.revision });
			if (!changed) throw gone();
			return changed;
		});
	}

	async function update(id: string, values: Partial<typeof items.$inferInsert>): Promise<void> {
		const updated = await db
			.update(items)
			.set(values)
			.where(eq(items.id, id))
			.returning({ id: items.id });
		if (!updated.length) throw gone();
	}

	function checkSlug(slug: string): string {
		const problem = findSlugProblem(slug);
		if (problem) throw new SlugError(problem);
		return slug;
	}
}

function slugTaken(slug: string): SlugError {
	return new SlugError(m.there_is_already_an_item_at({ slug }));
}

function gone(): ContentError {
	return new ContentError(m.this_item_no_longer_exists());
}
