import { asc, eq, sql, type SQL } from 'drizzle-orm';
import type { CmsConfig } from '../../core/config.js';
import {
	ContentError,
	findPageMedia,
	findSharedIds,
	insertShared,
	readDraftBlocks,
	readPage,
	validateDraft,
	validatePage,
	validatePageSettings,
	type PageContent,
	type PageInput,
	type StoredPage
} from '../../core/content.js';
import type { PageDraft } from '../../core/page-draft.js';
import type { PageSettings, PageStatus, PageSummary } from '../../core/page-settings.js';
import type { ListQuery, Paginated } from '../../core/pagination.js';
import { findPathProblem, normalizePath } from '../../core/paths.js';
import type { Database } from '../db/index.js';
import { layouts, pages } from '../db/schema.js';
import { paginate } from '../pagination.js';
import { contains } from '../search.js';
import { isUniqueViolation, PathError } from './errors.js';
import type { MediaService } from './media.js';
import { getLiveShared, getSharedInfo, holdShared, publishNewShared } from './shared-blocks.js';

export type PageService = ReturnType<typeof createPageService>;

/** Pages saved before they had a description must not count as changed once it is saved empty. */
const comparable = (content: typeof pages.draft | typeof pages.published) =>
	sql`'{"description": ""}'::jsonb || ${content}`;

const status = sql<PageStatus>`case
	when ${pages.published} is null then 'draft'
	when (${comparable(pages.published)}) = (${comparable(pages.draft)}) then 'published'
	else 'changed'
end`;

const summary = {
	id: pages.id,
	path: pages.path,
	title: sql<string>`${pages.draft} ->> 'title'`,
	description: sql<string>`coalesce(${pages.draft} ->> 'description', '')`,
	layout: sql<string>`${pages.draft} ->> 'layout'`,
	status
};

export function createPageService(
	db: Database,
	config: CmsConfig,
	media: Pick<MediaService, 'getFiles'>
) {
	return {
		/** The live page at a path, with the content of its layout and shared blocks. */
		async getPublished(path: string): Promise<PageContent | undefined> {
			const [row] = await db
				.select({ page: pages.published, layout: layouts.published })
				.from(pages)
				.leftJoin(layouts, eq(layouts.name, sql`${pages.published} ->> 'layout'`))
				.where(eq(pages.path, normalizePath(path)));

			if (!row?.page) return;

			const layout = row.layout ?? undefined;
			const shared = await getLiveShared(db, findSharedIds(row.page.blocks));
			const page = insertShared(row.page, shared);
			const files = await media.getFiles(findPageMedia(config, page, layout));
			return readPage(config, page, layout, files);
		},

		/** The pages by their path, as their drafts describe them. Searches paths and titles. */
		list({ search, page }: ListQuery): Promise<Paginated<PageSummary>> {
			const filter = contains(search, pages.path, summary.title);
			return paginate(page, db.$count(pages, filter), ({ limit, offset }) =>
				db
					.select(summary)
					.from(pages)
					.where(filter)
					.orderBy(asc(pages.path))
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
		async create({ path, title, description, layout }: PageSettings): Promise<string> {
			const draft = validatePage(config, { title, description, layout, blocks: [] });

			const [page] = await db
				.insert(pages)
				.values({ path: checkPath(path), draft })
				.onConflictDoNothing({ target: pages.path })
				.returning({ id: pages.id });

			if (!page) throw pathTaken(normalizePath(path));
			return page.id;
		},

		/** Everything but the path goes to the draft. A page has one path, so a new one is live at once. */
		async updateSettings(
			id: string,
			{ path, title, description, layout }: PageSettings
		): Promise<void> {
			validatePageSettings(config, { title, layout });
			const newPath = checkPath(path);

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
			await changeDraft(id, async (draft, tx) => {
				await holdShared(tx, findSharedIds(blocks));
				return { draft: { ...draft, blocks: readDraftBlocks(config, blocks, draft.blocks) } };
			});
		},

		/** Creates the page at a path, or replaces its draft. The live page doesn't change. */
		async saveDraft(path: string, input: PageInput): Promise<string> {
			const draft = validatePage(config, input);

			return db.transaction(async (tx) => {
				await holdShared(tx, findSharedIds(draft.blocks));

				const [page] = await tx
					.insert(pages)
					.values({ path: checkPath(path), draft })
					.onConflictDoUpdate({ target: pages.path, set: { draft, updatedAt: new Date() } })
					.returning({ id: pages.id });

				if (!page) throw new Error('Saving the page returned nothing');
				return page.id;
			});
		},

		/** Makes the draft live, if nothing in it is wrong, along with its shared blocks that never were. */
		async publish(id: string): Promise<void> {
			await changeDraft(id, async (saved, tx) => {
				const draft = validateDraft(config, saved);
				await publishNewShared(tx, config, findSharedIds(draft.blocks));
				return { draft, published: draft, publishedAt: new Date() };
			});
		},

		/** Takes the page offline. What was live is gone, but the draft stays. */
		async unpublish(id: string): Promise<void> {
			await updatePage(id, { published: null, publishedAt: null });
		},

		/** Removes a page for good, live version included. */
		async delete(id: string): Promise<void> {
			await db.delete(pages).where(eq(pages.id, id));
		}
	};

	async function changeDraft(
		id: string,
		change: (
			draft: StoredPage,
			tx: Pick<Database, 'select' | 'update'>
		) => Promise<Partial<typeof pages.$inferInsert>>
	): Promise<void> {
		await db.transaction(async (tx) => {
			// Locked, so that settings saved at the same time aren't overwritten.
			const [page] = await tx
				.select({ draft: pages.draft })
				.from(pages)
				.where(eq(pages.id, id))
				.for('update');
			if (!page) throw new ContentError('This page no longer exists');

			await tx
				.update(pages)
				.set(await change(page.draft, tx))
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

		if (!updated.length) throw new ContentError('This page no longer exists');
	}
}

function checkPath(path: string): string {
	const problem = findPathProblem(path);
	if (problem) throw new ContentError(`"${path}" can't be used as a path. ${problem}`);
	return normalizePath(path);
}

function pathTaken(path: string): PathError {
	return new PathError(`There is already a page at "${path}"`);
}
