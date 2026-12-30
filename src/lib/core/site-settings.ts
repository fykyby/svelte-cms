import * as v from 'valibot';
import type { PageStatus } from './page-settings.js';

/** What is set once for the whole site, as the admin panel shows it. */
export interface SiteSettings {
	/** What visitors get for addresses that lead nowhere. Null for the error page of the app. */
	notFoundPage: { id: string; path: string; status: PageStatus } | null;
	/** The id of an image. Null for the icon of the app. */
	favicon: string | null;
}

export const saveFaviconSchema = v.object({
	/** The id of an image. Empty for none. */
	image: v.union([v.literal(''), v.pipe(v.string(), v.uuid())])
});

export const saveNotFoundPageSchema = v.object({
	/** The id of a page. Empty for none. */
	page: v.union([v.literal(''), v.pipe(v.string(), v.uuid())])
});
