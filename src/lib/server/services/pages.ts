import { and, asc, eq, exists, isNull, not, sql, type SQL } from 'drizzle-orm';
import { findCollection, type CmsConfig } from '../../core/config.js';
import {
	checkItemBlocks,
	ContentError,
	findInPage,
	findPageLists,
	findPageOptions,
	findSharedIds,
	insertShared,
	readDraftBlocks,
	readPage,
	requireCollection,
	validateDraft,
	validatePage,
	validatePageSettings,
	type PageContent,
	type PageInput,
	type PageItem,
	type StoredLayout,
	type StoredPage
} from '../../core/content.js';
import {
	findMediaIds,
	findTargetLinks,
	type Fields,
	type FindInFields
} from '../../core/fields.js';
import {
	findPathRelationProblem,
	isTemplatePath,
	findTemplatePathProblem
} from '../../core/item-paths.js';
import type { PageDraft } from '../../core/page-draft.js';
import type {
	ListPagesQuery,
	PageSettings,
	PageStatus,
	PageSummary
} from '../../core/page-settings.js';
import type { Paginated } from '../../core/pagination.js';
import { normalizePath } from '../../core/paths.js';
import { findReferences } from '../../core/relations.js';
import type { Usage } from '../../core/usage.js';
import type { ListParams } from '../../core/visitors.js';
import type { Database } from '../db/index.js';
import { layouts, pages, siteSettings } from '../db/schema.js';
import { paginate } from '../pagination.js';
import { contains } from '../search.js';
import { sortBy, statusRank } from '../sorting.js';
import { isUniqueViolation, PathError } from './errors.js';
import { matchItems } from './item-paths.js';
import { loadLists, loadOptions, loadRelated, toLiveItem } from './live-items.js';
import { getLinkPaths } from './links.js';
import type { MediaService } from './media.js';
import { getLiveShared, getSharedInfo, holdShared, publishNewShared } from './shared-blocks.js';
import { findUsage } from './usage.js';

export type PageService = ReturnType<typeof createPageService>;

/** Pages saved before they had a description must not count as changed once it is saved empty. */
const comparable = (content: typeof pages.draft | typeof pages.published) =>
	sql`'{"description": ""}'::jsonb || ${content}`;

export const pageStatus = sql<PageStatus>`case
	when ${pages.published} is null then 'draft'
	when (${comparable(pages.published)}) = (${comparable(pages.draft)}) then 'published'
	else 'changed'
end`;

const summary = {
	id: pages.id,
	path: pages.path,
	collection: pages.collection,
	title: sql<string>`${pages.draft} ->> 'title'`,
	description: sql<string>`coalesce(${pages.draft} ->> 'description', '')`,
	layout: sql<string>`${pages.draft} ->> 'layout'`,
	status: pageStatus
};

interface FoundPage {
	page: StoredPage;
	layout?: StoredLayout;
	item?: PageItem;
}

export function createPageService(
	db: Database,
	config: CmsConfig,
	media: Pick<MediaService, 'getFiles'>
) {
	/** Whether a page is the one for addresses that lead nowhere. */
	const isNotFoundPage = exists(
		db
			.select({ id: siteSettings.id })
			.from(siteSettings)
			.where(eq(siteSettings.notFoundPage, pages.id))
	);

	return {
		/**
		 * The live page at a path, with the content of its layout and shared blocks, and its item if
		 * it shows one. `number` is the page of its lists: there is nothing past their end. `params`
		 * is what the visitor chose for them. The page for addresses that lead nowhere isn't found at
		 * its own address either.
		 */
		async getPublished(
			path: string,
			number = 1,
			params: ListParams = {}
		): Promise<PageContent | undefined> {
			const found = await findLivePage(path);
			return found && load(found, number, params);
		},

		/** The live page for addresses that lead nowhere, if there is one. */
		async getNotFound(): Promise<PageContent | undefined> {
			const found = await selectLive(and(isNotFoundPage, isNull(pages.collection)));
			return found && load(found, 1, {});
		},

		/** The pages as their drafts describe them, by their path if there is no other order. Searches paths and titles. */
		list({ search, page, sort, singleOnly }: ListPagesQuery): Promise<Paginated<PageSummary>> {
			const filter = and(
				contains(search, pages.path, summary.title),
				singleOnly ? isNull(pages.collection) : undefined
			);
			return paginate(page, db.$count(pages, filter), ({ limit, offset }) =>
				db
					.select(summary)
					.from(pages)
					.where(filter)
					.orderBy(
						...sortBy(sort, {
							path: pages.path,
							title: sql`lower(${summary.title})`,
							status: statusRank(pageStatus)
						}),
						asc(pages.path)
					)
					.limit(limit)
					.offset(offset)
			);
		},

		/** A page's draft, to edit it. */
		async getDraft(id: string): Promise<PageDraft | undefined> {
			const [row] = await db
				.select({ ...summary, draft: pages.draft })
				.from(pages)
				.where(eq(pages.id, id));
			if (!row) return;

			const { draft, ...page } = row;
			const sharedBlocks = await getSharedInfo(db, findSharedIds(draft.blocks));
			return { ...page, blocks: draft.blocks, sharedBlocks };
		},

		/** Adds an empty draft. */
		async create({
			path,
			title,
			description,
			layout,
			collection: name
		}: PageSettings & { collection?: string }): Promise<string> {
			const draft = validatePage(config, { title, description, layout, blocks: [] });
			const collection = name || null;
			if (collection) requireCollection(config, collection);
			const values = { path: checkPath(config, path, collection), collection, draft };

			try {
				const [page] = await db
					.insert(pages)
					.values(values)
					.onConflictDoNothing({ target: pages.path })
					.returning({ id: pages.id });

				if (!page) throw pathTaken(values.path);
				return page.id;
			} catch (error) {
				if (isUniqueViolation(error)) throw collectionTaken();
				throw error;
			}
		},

		/** Everything but the path goes to the draft. A page has one path, so a new one is live at once. */
		async updateSettings(
			id: string,
			{ path, title, description, layout }: PageSettings
		): Promise<void> {
			validatePageSettings(config, { title, layout });
			const [page] = await db
				.select({ collection: pages.collection })
				.from(pages)
				.where(eq(pages.id, id));
			if (!page) throw gone();
			const newPath = checkPath(config, path, page.collection);

			try {
				await updatePage(id, {
					path: newPath,
					// Leaves the blocks alone, in case someone is editing them.
					draft: sql`${pages.draft} || ${JSON.stringify({ title, description, layout })}::jsonb`
				});
			} catch (error) {
				if (isUniqueViolation(error)) throw pathTaken(newPath);
				throw error;
			}
		},

		/** Replaces the blocks of the draft, mistakes included. The live page doesn't change. */
		async saveBlocks(id: string, blocks: PageInput['blocks']): Promise<void> {
			await changeDraft(id, async (draft, tx, collection) => {
				checkItemBlocks(config, blocks, collection);
				await holdShared(tx, findSharedIds(blocks));
				return {
					draft: { ...draft, blocks: readDraftBlocks(config, blocks, draft.blocks, collection) }
				};
			});
		},

		/**
		 * Creates the page at a path, or replaces its draft. The live page doesn't change. With a
		 * `collection`, it shows the collection's items, and its path ends with `/[slug]`.
		 */
		async saveDraft(path: string, input: PageInput & { collection?: string }): Promise<string> {
			const collection = input.collection ?? null;
			if (collection) requireCollection(config, collection);
			const draft = validatePage(config, input, [], collection);
			checkItemBlocks(config, draft.blocks, collection);
			const values = { path: checkPath(config, path, collection), collection, draft };

			try {
				return await db.transaction(async (tx) => {
					await holdShared(tx, findSharedIds(draft.blocks));

					const [page] = await tx
						.insert(pages)
						.values(values)
						.onConflictDoUpdate({
							target: pages.path,
							set: { collection, draft, updatedAt: new Date() }
						})
						.returning({ id: pages.id });

					if (!page) throw new Error('Saving the page returned nothing');
					return page.id;
				});
			} catch (error) {
				if (isUniqueViolation(error)) throw collectionTaken();
				throw error;
			}
		},

		/** Makes the draft live, if nothing in it is wrong, along with its shared blocks that never were. */
		async publish(id: string): Promise<void> {
			await changeDraft(id, async (saved, tx, collection) => {
				const draft = validateDraft(config, saved, collection);
				checkItemBlocks(config, draft.blocks, collection);
				await publishNewShared(tx, config, findSharedIds(draft.blocks));
				return { draft, published: draft, publishedAt: new Date() };
			});
		},

		/** Takes the page offline. What was live is gone, but the draft stays. */
		async unpublish(id: string): Promise<void> {
			await updatePage(id, { published: null, publishedAt: null });
		},

		/** What links to these pages. */
		findUsage: (ids: string[]): Promise<Usage> => findUsage(db, config, ids),

		/** Removes a page for good, live version included. */
		async delete(id: string): Promise<void> {
			const [used] = await db
				.select({ id: pages.id })
				.from(pages)
				.where(and(eq(pages.id, id), isNotFoundPage));
			if (used) {
				throw new ContentError(
					'Visitors get this page for addresses that lead nowhere. Choose another one in the site settings first'
				);
			}
			await db.delete(pages).where(eq(pages.id, id));
		}
	};

	/** Adds everything that a live page shows. */
	async function load(
		found: FoundPage,
		number: number,
		params: ListParams
	): Promise<PageContent | undefined> {
		const { layout, item } = found;
		const shared = await getLiveShared(db, findSharedIds(found.page.blocks));
		const page = insertShared(found.page, shared);

		const options = await loadOptions(db, findPageOptions(config, page));
		const queries = findPageLists(config, page, { item, params, options });
		const lists = await loadLists(db, config, queries, number);
		const paginated = [...lists].filter(([id]) => queries.get(id)?.paginated);
		if (
			number > 1 &&
			paginated.length &&
			paginated.every(([, { pageCount }]) => number > pageCount)
		) {
			return;
		}

		const shown: { fields: Fields; data: unknown }[] = [
			...(item ? [{ fields: item.collection.fields, data: item.data }] : []),
			...[...lists].flatMap(([id, { items }]) =>
				items.map(({ data }) => ({ fields: queries.get(id)?.fields ?? {}, data }))
			)
		];
		const related = await loadRelated(
			db,
			config,
			shown.flatMap(({ fields, data }) => findReferences(fields, data))
		);
		for (const { collection, data } of related.values()) {
			shown.push({ fields: findCollection(config, collection)?.fields ?? {}, data });
		}

		const findAll = (find: FindInFields) => [
			...new Set([
				...findInPage(config, page, layout, find),
				...shown.flatMap(({ fields, data }) => find(fields, data))
			])
		];
		const [files, links] = await Promise.all([
			media.getFiles(findAll(findMediaIds)),
			getLinkPaths(db, config, findAll(findTargetLinks))
		]);
		return readPage(config, page, layout, files, {
			lists,
			related,
			links,
			item,
			params,
			options
		});
	}

	/** A page of its own goes before the one for all items of a collection. */
	async function findLivePage(path: string): Promise<FoundPage | undefined> {
		const normalized = normalizePath(path);
		const own = await selectLive(
			and(eq(pages.path, normalized), isNull(pages.collection), not(isNotFoundPage))
		);
		if (own) return own;

		const match = (await matchItems(db, config, [normalized])).find(
			(match) => match.path === normalized
		);
		if (!match) return;

		const { collection, item } = match;
		const found = await selectLive(eq(pages.collection, collection.name));
		return found && { ...found, item: { ...toLiveItem(item, normalized), collection } };
	}

	async function selectLive(filter: SQL | undefined) {
		const [row] = await db
			.select({
				page: pages.published,
				layout: layouts.published
			})
			.from(pages)
			.leftJoin(layouts, eq(layouts.name, sql`${pages.published} ->> 'layout'`))
			.where(filter);
		return row?.page ? { page: row.page, layout: row.layout ?? undefined } : undefined;
	}

	async function changeDraft(
		id: string,
		change: (
			draft: StoredPage,
			tx: Pick<Database, 'select' | 'update'>,
			collection: string | null
		) => Promise<Partial<typeof pages.$inferInsert>>
	): Promise<void> {
		await db.transaction(async (tx) => {
			// Locked, so that settings saved at the same time aren't overwritten.
			const [page] = await tx
				.select({ draft: pages.draft, collection: pages.collection })
				.from(pages)
				.where(eq(pages.id, id))
				.for('update');
			if (!page) throw gone();

			await tx
				.update(pages)
				.set(await change(page.draft, tx, page.collection))
				.where(eq(pages.id, id));
		});
	}

	async function updatePage(
		id: string,
		values: { path?: string; draft?: SQL; published?: null; publishedAt?: null }
	): Promise<void> {
		const updated = await db
			.update(pages)
			.set(values)
			.where(eq(pages.id, id))
			.returning({ id: pages.id });

		if (!updated.length) throw gone();
	}
}

function checkPath(config: CmsConfig, path: string, collection: string | null): string {
	const problem = findTemplatePathProblem(path);
	if (problem) throw new ContentError(`"${path}" can't be used as a path. ${problem}`);

	const normalized = normalizePath(path);
	if (collection && !isTemplatePath(normalized)) {
		throw new PathError('End the path with /[slug], which stands for the slug of each item');
	}
	if (!collection && isTemplatePath(normalized)) {
		throw new PathError(
			'Only a page that shows the items of a collection can have [slug] in its path'
		);
	}
	const definition = collection && findCollection(config, collection);
	const relationProblem = definition && findPathRelationProblem(normalized, definition);
	if (relationProblem) throw new PathError(relationProblem);
	return normalized;
}

function collectionTaken(): ContentError {
	return new ContentError('This collection already has a page for its items');
}

function gone(): ContentError {
	return new ContentError('This page no longer exists');
}

function pathTaken(path: string): PathError {
	return new PathError(`There is already a page at "${path}"`);
}
