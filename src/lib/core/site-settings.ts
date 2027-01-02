import * as v from 'valibot';
import { m } from '../paraglide/messages.js';
import type { StoredLocation } from './locations.js';
import type { PageCacheSettings } from './page-cache.js';
import type { PageStatus } from './page-settings.js';
import type { SiteIdentity } from './site-identity.js';

/** A page that visitors get when something is wrong. */
export interface ChosenPage {
	id: string;
	path: string;
	status: PageStatus;
}

/** What is set once for the whole site, as the admin panel shows it. */
export interface SiteSettings {
	/** What visitors get for addresses that lead nowhere. Null for the built-in page. */
	notFoundPage: ChosenPage | null;
	/** What they get when something else goes wrong. Null for the built-in page. */
	errorPage: ChosenPage | null;
	/** The id of an image. Null for the icon of the app. */
	favicon: string | null;
	maintenance: MaintenanceSettings;
	/** Whether search engines can list the site. */
	indexed: boolean;
	/** Whether crawlers that collect texts to train AI models are asked to stay away. */
	blockAiTraining: boolean;
	identity: SiteIdentity;
	/** The id of an image. */
	logo: string | null;
	locations: StoredLocation[];
	/** The id of the image that shared links show for pages without one of their own. */
	shareImage: string | null;
	verification: SiteVerification;
	/** What breadcrumbs call the home page. */
	homeLabel: string;
	pageCache: PageCacheSettings;
}

/** Until an admin saves another one. The title of the home page is often a whole sentence. */
export const DEFAULT_HOME_LABEL = 'Home';

export const saveHomeLabelSchema = v.object({
	/** Empty for the default. */
	label: v.optional(
		v.pipe(v.string(), v.trim(), v.maxLength(100, m.use_at_most_100_characters)),
		''
	)
});

/** The codes that show search engines whose site it is. Empty if there is none. */
export interface SiteVerification {
	google: string;
	bing: string;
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
		v.string(m.enter_a_title),
		v.trim(),
		v.nonEmpty(m.enter_a_title),
		v.maxLength(200, m.use_at_most_200_characters)
	),
	text: v.optional(
		v.pipe(v.string(), v.trim(), v.maxLength(1000, m.use_at_most_1000_characters)),
		''
	)
});

export const saveIndexedSchema = v.object({ indexed: v.optional(v.boolean(), false) });

export const saveAiTrainingSchema = v.object({ blocked: v.optional(v.boolean(), false) });

/** Accepts the whole tag too, as that is what search engines offer to copy. */
const verificationCode = v.optional(
	v.pipe(
		v.string(),
		v.trim(),
		v.transform((text) => /\bcontent=["']([^"']*)["']/i.exec(text)?.[1]?.trim() ?? text),
		v.regex(/^[\w=.-]*$/, m.paste_only_the_code_or_the_whole),
		v.maxLength(200, m.this_code_is_too_long)
	),
	''
);

export const saveVerificationSchema = v.object({
	google: verificationCode,
	bing: verificationCode
});

/** For the favicon and the image of shared links. */
export const saveSiteImageSchema = v.object({
	/** The id of an image. Empty for none. */
	image: v.union([v.literal(''), v.pipe(v.string(), v.uuid())])
});

/** For the page for addresses that lead nowhere, and the one for other errors. */
export const savePageChoiceSchema = v.object({
	/** The id of a page. Empty for none. */
	page: v.union([v.literal(''), v.pipe(v.string(), v.uuid())])
});
