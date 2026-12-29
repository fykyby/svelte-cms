import { eq, sql } from 'drizzle-orm';
import type { CmsConfig } from '../../core/config.js';
import {
	ContentError,
	readPage,
	validatePage,
	type PageContent,
	type PageInput
} from '../../core/content.js';
import { isReservedPath, normalizePath } from '../../core/paths.js';
import type { Database } from '../db/index.js';
import { layouts, pages } from '../db/schema.js';

export type PageService = ReturnType<typeof createPageService>;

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

		/** Creates the page at a path, or replaces its draft. The live page doesn't change. */
		async saveDraft(path: string, input: PageInput): Promise<void> {
			if (isReservedPath(path)) {
				throw new ContentError(`"${normalizePath(path)}" is reserved: paths can't start with "/_"`);
			}

			const draft = validatePage(config, input);

			await db
				.insert(pages)
				.values({ path: normalizePath(path), draft })
				.onConflictDoUpdate({ target: pages.path, set: { draft, updatedAt: new Date() } });
		},

		/** Makes the draft live. */
		async publish(path: string): Promise<void> {
			const updated = await db
				.update(pages)
				.set({ published: sql`${pages.draft}`, publishedAt: new Date() })
				.where(eq(pages.path, normalizePath(path)))
				.returning({ id: pages.id });

			if (!updated.length) throw new ContentError(`There is no page at "${normalizePath(path)}"`);
		}
	};
}
