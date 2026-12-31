import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { ContentError } from '../../core/content.js';
import {
	DEFAULT_MAINTENANCE_MESSAGE,
	type MaintenanceMessage,
	type MaintenanceSettings,
	type SiteSettings
} from '../../core/site-settings.js';
import type { Database } from '../db/index.js';
import { media, pages, siteSettings } from '../db/schema.js';
import { pageStatus } from './pages.js';

export type SiteSettingsService = ReturnType<typeof createSiteSettingsService>;

const maintenanceColumns = {
	enabled: siteSettings.maintenance,
	title: siteSettings.maintenanceTitle,
	text: siteSettings.maintenanceText
};

const readMaintenance = (row?: {
	enabled: boolean;
	title: string | null;
	text: string | null;
}): MaintenanceSettings => ({
	enabled: row?.enabled ?? false,
	title: row?.title ?? DEFAULT_MAINTENANCE_MESSAGE.title,
	text: row?.text ?? DEFAULT_MAINTENANCE_MESSAGE.text
});

export function createSiteSettingsService(db: Database) {
	return {
		async get(): Promise<SiteSettings> {
			const [row] = await db
				.select({
					favicon: siteSettings.favicon,
					notFoundPage: { id: pages.id, path: pages.path, status: pageStatus },
					maintenance: maintenanceColumns,
					indexed: siteSettings.indexed
				})
				.from(siteSettings)
				.leftJoin(pages, eq(pages.id, siteSettings.notFoundPage));
			return {
				favicon: row?.favicon ?? null,
				notFoundPage: row?.notFoundPage ?? null,
				maintenance: readMaintenance(row?.maintenance),
				indexed: row?.indexed ?? true
			};
		},

		/** What visitors get instead of the site, or undefined if it isn't in maintenance. */
		async getMaintenanceMessage(): Promise<MaintenanceMessage | undefined> {
			const [row] = await db.select(maintenanceColumns).from(siteSettings);
			const { enabled, title, text } = readMaintenance(row);
			return enabled ? { title, text } : undefined;
		},

		/** Works at once, for every page of the site. */
		async setMaintenance({ enabled, title, text }: MaintenanceSettings): Promise<void> {
			const values = { maintenance: enabled, maintenanceTitle: title, maintenanceText: text };
			await db
				.insert(siteSettings)
				.values(values)
				.onConflictDoUpdate({ target: siteSettings.id, set: values });
		},

		/** Whether search engines can list the site. */
		async isIndexed(): Promise<boolean> {
			const [row] = await db.select({ indexed: siteSettings.indexed }).from(siteSettings);
			return row?.indexed ?? true;
		},

		/** Works at once, for every page of the site, whatever is set for the page itself. */
		async setIndexed(indexed: boolean): Promise<void> {
			await db
				.insert(siteSettings)
				.values({ indexed })
				.onConflictDoUpdate({ target: siteSettings.id, set: { indexed } });
		},

		/** Chooses the image that the icons of the site are made from, or none. */
		async setFavicon(id: string | null): Promise<void> {
			await db.transaction(async (tx) => {
				if (id) {
					// Locked, so that it isn't deleted at the same time.
					const [image] = await tx
						.select({ id: media.id })
						.from(media)
						.where(and(eq(media.id, id), isNotNull(media.widths)))
						.for('share');
					if (!image) throw new ContentError('This image no longer exists');
				}
				await tx
					.insert(siteSettings)
					.values({ favicon: id })
					.onConflictDoUpdate({ target: siteSettings.id, set: { favicon: id } });
			});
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
