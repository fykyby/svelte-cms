import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { m } from '../../paraglide/messages.js';
import { ContentError } from '../../core/content.js';
import {
	DEFAULT_HOME_LABEL,
	DEFAULT_MAINTENANCE_MESSAGE,
	type MaintenanceMessage,
	type MaintenanceSettings,
	type SiteSettings,
	type SiteVerification
} from '../../core/site-settings.js';
import { DEFAULT_CACHE_SECONDS } from '../../core/page-cache.js';
import type { StoredLocation } from '../../core/locations.js';
import { DEFAULT_IDENTITY, type SiteIdentity } from '../../core/site-identity.js';
import type { Database } from '../db/index.js';
import { media, pages, siteSettings } from '../db/schema.js';
import { getPageStatus } from './pages.js';
import { checkFiles } from './usable-files.js';

const errorPages = alias(pages, 'error_pages');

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
					notFoundPage: { id: pages.id, path: pages.path, status: getPageStatus(pages) },
					errorPage: {
						id: errorPages.id,
						path: errorPages.path,
						status: getPageStatus(errorPages)
					},
					maintenance: maintenanceColumns,
					indexed: siteSettings.indexed,
					blockAiTraining: siteSettings.blockAiTraining,
					identity: siteSettings.identity,
					logo: siteSettings.logo,
					locations: siteSettings.locations,
					shareImage: siteSettings.shareImage,
					google: siteSettings.googleVerification,
					bing: siteSettings.bingVerification,
					homeLabel: siteSettings.homeLabel,
					pageCache: { enabled: siteSettings.cachePages, seconds: siteSettings.cacheSeconds }
				})
				.from(siteSettings)
				.leftJoin(pages, eq(pages.id, siteSettings.notFoundPage))
				.leftJoin(errorPages, eq(errorPages.id, siteSettings.errorPage));
			return {
				favicon: row?.favicon ?? null,
				notFoundPage: row?.notFoundPage ?? null,
				errorPage: row?.errorPage ?? null,
				maintenance: readMaintenance(row?.maintenance),
				indexed: row?.indexed ?? true,
				blockAiTraining: row?.blockAiTraining ?? false,
				identity: { ...DEFAULT_IDENTITY, ...row?.identity },
				logo: row?.logo ?? null,
				locations: row?.locations ?? [],
				shareImage: row?.shareImage ?? null,
				verification: { google: row?.google ?? '', bing: row?.bing ?? '' },
				homeLabel: row?.homeLabel ?? DEFAULT_HOME_LABEL,
				pageCache: row?.pageCache ?? { enabled: true, seconds: DEFAULT_CACHE_SECONDS }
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
			await save(db, values);
		},

		/** Whether search engines can list the site. */
		async isIndexed(): Promise<boolean> {
			const [row] = await db.select({ indexed: siteSettings.indexed }).from(siteSettings);
			return row?.indexed ?? true;
		},

		/** Works at once, for every page of the site, whatever is set for the page itself. */
		async setIndexed(indexed: boolean): Promise<void> {
			await save(db, { indexed });
		},

		/** Whether crawlers that collect texts to train AI models are asked to stay away. */
		async setAiTrainingBlocked(blocked: boolean): Promise<void> {
			await save(db, { blockAiTraining: blocked });
		},

		/** What breadcrumbs call the home page. Empty for the default. */
		async setHomeLabel(label: string): Promise<void> {
			await save(db, { homeLabel: label || null });
		},

		async setVerification({ google, bing }: SiteVerification): Promise<void> {
			await save(db, { googleVerification: google || null, bingVerification: bing || null });
		},

		/** Says who runs the site. `logo` is the id of an image, or null for none. */
		async setIdentity(identity: SiteIdentity, logo: string | null): Promise<void> {
			await db.transaction(async (tx) => {
				if (logo) await holdImage(tx, logo);
				await save(tx, { identity, logo });
			});
		},

		/** Says where customers can come, and when. */
		async setLocations(locations: StoredLocation[]): Promise<void> {
			await save(db, { locations });
		},

		/** Chooses the image that the icons of the site are made from, or none. */
		async setFavicon(id: string | null): Promise<void> {
			await db.transaction(async (tx) => {
				if (id) await holdImage(tx, id);
				await save(tx, { favicon: id });
			});
		},

		/** Chooses what shared links show for pages without an image of their own, or nothing. */
		async setShareImage(id: string | null): Promise<void> {
			await db.transaction(async (tx) => {
				if (id) await holdImage(tx, id);
				await save(tx, { shareImage: id });
			});
		},

		/**
		 * Chooses the page for addresses that lead nowhere, or none. It has no effect until it is
		 * published.
		 */
		async setNotFoundPage(id: string | null): Promise<void> {
			await db.transaction(async (tx) => {
				if (id) await holdPage(tx, id);
				await save(tx, { notFoundPage: id });
			});
		},

		/** Chooses the page for all other errors, or none. It has no effect until it is published. */
		async setErrorPage(id: string | null): Promise<void> {
			await db.transaction(async (tx) => {
				if (id) await holdPage(tx, id);
				await save(tx, { errorPage: id });
			});
		}
	};
}

/** Changes some of the settings, which are all in one row. */
async function save(
	db: Pick<Database, 'insert'>,
	values: Partial<typeof siteSettings.$inferInsert>
): Promise<void> {
	await db
		.insert(siteSettings)
		.values(values)
		.onConflictDoUpdate({ target: siteSettings.id, set: values });
}

/** Locks a page of its own, so that it isn't deleted at the same time. */
async function holdPage(db: Pick<Database, 'select'>, id: string): Promise<void> {
	const [page] = await db
		.select({ id: pages.id })
		.from(pages)
		.where(and(eq(pages.id, id), isNull(pages.collection)))
		.for('share');
	if (!page) throw new ContentError(m.this_page_no_longer_exists());
}

/** Locks an image, so that it isn't deleted at the same time. */
async function holdImage(db: Pick<Database, 'select'>, id: string): Promise<void> {
	const [image] = await db
		.select({ id: media.id })
		.from(media)
		.where(and(eq(media.id, id), isNotNull(media.widths)))
		.for('share');
	if (!image) throw new ContentError(m.this_image_no_longer_exists());
	await checkFiles(db, [id]);
}
