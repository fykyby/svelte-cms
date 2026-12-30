import { and, eq, isNull } from 'drizzle-orm';
import { ContentError } from '../../core/content.js';
import type { SiteSettings } from '../../core/site-settings.js';
import type { Database } from '../db/index.js';
import { pages, siteSettings } from '../db/schema.js';
import { pageStatus } from './pages.js';

export type SiteSettingsService = ReturnType<typeof createSiteSettingsService>;

export function createSiteSettingsService(db: Database) {
	return {
		async get(): Promise<SiteSettings> {
			const [notFoundPage] = await db
				.select({ id: pages.id, path: pages.path, status: pageStatus })
				.from(siteSettings)
				.innerJoin(pages, eq(pages.id, siteSettings.notFoundPage));
			return { notFoundPage: notFoundPage ?? null };
		},

		/**
		 * Chooses the page for addresses that lead nowhere, or none. It has no effect until it is
		 * published.
		 */
		async setNotFoundPage(id: string | null): Promise<void> {
			await db.transaction(async (tx) => {
				if (id) {
					// Locked, so that it isn't deleted at the same time.
					const [page] = await tx
						.select({ id: pages.id })
						.from(pages)
						.where(and(eq(pages.id, id), isNull(pages.collection)))
						.for('share');
					if (!page) throw new ContentError('This page no longer exists');
				}
				await tx
					.insert(siteSettings)
					.values({ notFoundPage: id })
					.onConflictDoUpdate({ target: siteSettings.id, set: { notFoundPage: id } });
			});
		}
	};
}
