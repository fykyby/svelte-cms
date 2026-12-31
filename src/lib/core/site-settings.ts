import * as v from 'valibot';
import type { PageStatus } from './page-settings.js';

/** What is set once for the whole site, as the admin panel shows it. */
export interface SiteSettings {
	/** What visitors get for addresses that lead nowhere. Null for the error page of the app. */
	notFoundPage: { id: string; path: string; status: PageStatus } | null;
	/** The id of an image. Null for the icon of the app. */
	favicon: string | null;
	maintenance: MaintenanceSettings;
	/** Whether search engines can list the site. */
	indexed: boolean;
}

/** What the admin panel shows on every page. */
export interface SiteStatus {
	/** Whether visitors get the maintenance message. */
	maintenance: boolean;
	indexed: boolean;
}

/** What visitors get instead of the site while it is in maintenance. */
export interface MaintenanceMessage {
	title: string;
	/** Can be empty. */
	text: string;
}

export interface MaintenanceSettings extends MaintenanceMessage {
	enabled: boolean;
}

/** Until an admin saves another one. */
export const DEFAULT_MAINTENANCE_MESSAGE: MaintenanceMessage = {
	title: "We'll be back soon",
	text: "We're updating the site. Please check back later."
};

export const saveMaintenanceSchema = v.object({
	enabled: v.optional(v.boolean(), false),
	title: v.pipe(
		v.string('Enter a title'),
		v.trim(),
		v.nonEmpty('Enter a title'),
		v.maxLength(200, 'Use at most 200 characters')
	),
	text: v.optional(
		v.pipe(v.string(), v.trim(), v.maxLength(1000, 'Use at most 1000 characters')),
		''
	)
});

export const saveIndexedSchema = v.object({ indexed: v.optional(v.boolean(), false) });

export const saveFaviconSchema = v.object({
	/** The id of an image. Empty for none. */
	image: v.union([v.literal(''), v.pipe(v.string(), v.uuid())])
});

export const saveNotFoundPageSchema = v.object({
	/** The id of a page. Empty for none. */
	page: v.union([v.literal(''), v.pipe(v.string(), v.uuid())])
});
