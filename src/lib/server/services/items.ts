import { and, desc, eq, sql } from 'drizzle-orm';
import type { CollectionSummary, ItemDraft, ItemSummary } from '../../core/collections.js';
import { findCollection, type CmsConfig } from '../../core/config.js';
import {
	ContentError,
	readDraftItem,
	requireCollection,
	validateItem,
	type StoredItem
} from '../../core/content.js';
import { summarize } from '../../core/fields.js';
import { findTitleField } from '../../core/items.js';
import type { PageStatus } from '../../core/page-settings.js';
import type { ListQuery, Paginated } from '../../core/pagination.js';
import { fillTemplatePath, findSlugProblem } from '../../core/slugs.js';
import type { Database } from '../db/index.js';
import { items, pages } from '../db/schema.js';
import { paginate } from '../pagination.js';
import { contains } from '../search.js';
import { isUniqueViolation, SlugError } from './errors.js';
import { getLiveTemplates } from './live-items.js';

export type ItemService = ReturnType<typeof createItemService>;

const columns = {
	id: items.id,
	collection: items.collection,
	slug: items.slug,
	draft: items.draft,
	status: sql<PageStatus>`case
		when ${items.published} is null then 'draft'
		when ${items.published} = ${items.draft} then 'published'
		else 'changed'
	end`
};

interface Row {
	id: string;
	collection: string;
	slug: string;
	draft: StoredItem;
	status: PageStatus;
}

export function createItemService(db: Database, config: CmsConfig) {
	return {
		/** The collections in the order of the config. */
		async listCollections(): Promise<CollectionSummary[]> {
			const [counts, templates] = await Promise.all([
				db
					.select({ name: items.collection, count: sql<number>`count(*)::int` })
					.from(items)
					.groupBy(items.collection),
				db.select({ name: pages.collection, path: pages.path }).from(pages)
			]);
			const byName = new Map(counts.map(({ name, count }) => [name, count]));

			return (config.collections ?? []).map(({ name, label }) => ({
				name,
				label,
				items: byName.get(name) ?? 0,
				path: templates.find((page) => page.name === name)?.path ?? null
			}));
		},

		/** A collection's items, the newest first. Searches their first text field and slug. */
		async list(collection: string, { search, page }: ListQuery): Promise<Paginated<ItemSummary>> {
			const titleField = findTitleField(findCollection(config, collection)?.fields ?? {});
			const filter = and(
				eq(items.collection, collection),
				contains(
					search,
					items.slug,
					...(titleField ? [sql`${items.draft} -> 'data' ->> ${titleField}::text`] : [])
				)
			);
			const template = (await getLiveTemplates(db, [collection])).get(collection);

			return paginate(page, db.$count(items, filter), async ({ limit, offset }) => {
				const rows = await db
					.select(columns)
					.from(items)
					.where(filter)
					.orderBy(desc(items.createdAt), desc(items.id))
					.limit(limit)
					.offset(offset);
				return rows.map((row) => toSummary(row, template));
			});
		},

		/** An item's draft, to edit it. */
		async getDraft(id: string): Promise<ItemDraft | undefined> {
			const [row] = await db.select(columns).from(items).where(eq(items.id, id));
			if (!row) return;

			const { collection, draft } = row;
			const template = (await getLiveTemplates(db, [collection])).get(collection);
			return { ...toSummary(row, template), collection, data: draft.data };
		},

		/** Adds a draft. */
		async create(input: {
			collection: string;
			slug: string;
			/** For the first text field, if the collection has one. */
			title: string;
		}): Promise<string> {
			const { collection, slug, title } = input;
			const titleField = findTitleField(requireCollection(config, collection).fields);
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
					set: { draft, updatedAt: new Date() }
				})
				.returning({ id: items.id });

			if (!item) throw new Error('Saving the item returned nothing');
			return item.id;
		},

		/** Changes the slug, and with it the path. Like a page's, it isn't part of the draft. */
		async move(id: string, slug: string): Promise<void> {
			try {
				await update(id, { slug: checkSlug(slug) });
			} catch (error) {
				if (isUniqueViolation(error)) throw slugTaken(slug);
				throw error;
			}
		},

		/** Replaces the draft, mistakes included. The live site doesn't change. */
		async saveDraft(id: string, data: Record<string, unknown>): Promise<void> {
			await change(id, ({ collection }) => ({ draft: readDraftItem(config, collection, data) }));
		},

		/** Makes the draft live, if nothing in it is wrong. */
		async publish(id: string): Promise<void> {
			await change(id, ({ collection, draft: saved, publishedAt }) => {
				const draft = validateItem(config, collection, saved);
				// Lists show the newest first, and correcting an old item doesn't make it new.
				return { draft, published: draft, publishedAt: publishedAt ?? new Date() };
			});
		},

		/** Takes the item offline. What was live is gone, but the draft stays. */
		async unpublish(id: string): Promise<void> {
			await update(id, { published: null, publishedAt: null });
		},

		/** Removes an item for good, live version included. */
		async delete(id: string): Promise<void> {
			await db.delete(items).where(eq(items.id, id));
		}
	};

	function toSummary(
		{ id, collection, slug, draft, status }: Row,
		template: string | undefined
	): ItemSummary {
		const fields = findCollection(config, collection)?.fields ?? {};
		return {
			id,
			slug,
			title: summarize(fields, draft.data) ?? slug,
			status,
			path: template === undefined ? null : fillTemplatePath(template, slug)
		};
	}

	async function change(
		id: string,
		update: (
			item: Pick<typeof items.$inferSelect, 'collection' | 'draft' | 'publishedAt'>
		) => Partial<typeof items.$inferInsert>
	): Promise<void> {
		await db.transaction(async (tx) => {
			const [item] = await tx
				.select({
					collection: items.collection,
					draft: items.draft,
					publishedAt: items.publishedAt
				})
				.from(items)
				.where(eq(items.id, id))
				.for('update');
			if (!item) throw gone();

			await tx.update(items).set(update(item)).where(eq(items.id, id));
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

/** Names items in messages, such as `Post “Hello”`. */
export function describeItem(
	config: CmsConfig,
	{ collection, slug, draft }: Pick<Row, 'collection' | 'slug' | 'draft'>
): string {
	const { itemLabel, fields } = requireCollection(config, collection);
	return `${itemLabel} “${summarize(fields, draft.data) ?? slug}”`;
}

function slugTaken(slug: string): SlugError {
	return new SlugError(`There is already an item with the slug "${slug}"`);
}

function gone(): ContentError {
	return new ContentError('This item no longer exists');
}
