import { asc, eq, sql, type SQL } from 'drizzle-orm';
import type { CmsConfig } from '../../core/config.js';
import {
	ContentError,
	readPage,
	validatePage,
	validatePageSettings,
	type PageContent,
	type PageInput
} from '../../core/content.js';
import type { PageSettings, PageStatus, PageSummary } from '../../core/page-settings.js';
import { findPathProblem, normalizePath } from '../../core/paths.js';
import type { Database } from '../db/index.js';
import { layouts, pages } from '../db/schema.js';

export type PageService = ReturnType<typeof createPageService>;

export class PathTakenError extends ContentError {
	constructor(path: string) {
		super(`There is already a page at "${path}"`);
	}
}

const status = sql<PageStatus>`case
	when ${pages.published} is null then 'draft'
	when ${pages.published} = ${pages.draft} then 'published'
	else 'changed'
end`;

export function createPageService(db: Database, config: CmsConfig) {
	return {
		/** The live page at a path, with its layout's content. */
		async getPublished(path: string): Promise<PageContent | undefined> {
			const [row] = await db
				.select({ page: pages.published, layout: layouts.published })
				.from(pages)
				.leftJoin(layouts, eq(layouts.name, sql`${pages.published} ->> 'layout'`))
				.where(eq(pages.path, normalizePath(path)));

			return row?.page ? readPage(config, row.page, row.layout ?? undefined) : undefined;
		},

		/** Every page, as its draft describes it. */
		list(): Promise<PageSummary[]> {
			return db
				.select({
					id: pages.id,
					path: pages.path,
					title: sql<string>`${pages.draft} ->> 'title'`,
					layout: sql<string>`${pages.draft} ->> 'layout'`,
					status
				})
				.from(pages)
				.orderBy(asc(pages.path));
		},

		/** Adds an empty draft. */
		async create({ path, title, layout }: PageSettings): Promise<string> {
			const draft = validatePage(config, { title, layout, blocks: [] });

			const [page] = await db
				.insert(pages)
				.values({ path: checkPath(path), draft })
				.onConflictDoNothing({ target: pages.path })
				.returning({ id: pages.id });

			if (!page) throw new PathTakenError(normalizePath(path));
			return page.id;
		},

		/** The title and layout go to the draft. A page has one path, so a new one is live at once. */
		async updateSettings(id: string, { path, title, layout }: PageSettings): Promise<void> {
			validatePageSettings(config, { title, layout });
			const newPath = checkPath(path);

			try {
				await updatePage(id, {
					path: newPath,
					// Leaves the blocks alone, in case someone is editing them.
					draft: sql`${pages.draft} || ${JSON.stringify({ title, layout })}::jsonb`
				});
			} catch (error) {
				if (isUniqueViolation(error)) throw new PathTakenError(newPath);
				throw error;
			}
		},

		/** Creates the page at a path, or replaces its draft. The live page doesn't change. */
		async saveDraft(path: string, input: PageInput): Promise<string> {
			const draft = validatePage(config, input);

			const [page] = await db
				.insert(pages)
				.values({ path: checkPath(path), draft })
				.onConflictDoUpdate({ target: pages.path, set: { draft, updatedAt: new Date() } })
				.returning({ id: pages.id });

			if (!page) throw new Error('Saving the page returned nothing');
			return page.id;
		},

		/** Makes the draft live. */
		async publish(id: string): Promise<void> {
			await updatePage(id, { published: sql`${pages.draft}`, publishedAt: new Date() });
		},

		/** Removes a page for good, live version included. */
		async delete(id: string): Promise<void> {
			await db.delete(pages).where(eq(pages.id, id));
		}
	};

	async function updatePage(
		id: string,
		values: { path?: string; draft?: SQL; published?: SQL; publishedAt?: Date }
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

function isUniqueViolation(error: unknown): boolean {
	const cause = error instanceof Error ? error.cause : undefined;
	return typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === '23505';
}
