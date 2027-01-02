import { sql } from 'drizzle-orm';
import {
	bigint,
	boolean,
	check,
	index,
	integer,
	jsonb,
	text,
	timestamp,
	unique,
	uuid
} from 'drizzle-orm/pg-core';
import type { StoredLocation } from '../../core/locations.js';
import type { MediaAccess } from '../../core/media.js';
import type { SiteIdentity } from '../../core/site-identity.js';
import type { SharedContent, StoredItem, StoredLayout, StoredPage } from '../../core/content.js';
import type { DraftTarget } from '../../core/presence.js';
import type { SearchFocus } from '../../core/search-focus.js';
import { user } from './auth.schema.js';
import { cmsSchema } from './cms-schema.js';

export { cmsSchema };
export * from './auth.schema.js';

/**
 * What users can do in the admin panel, apart from admins. `user.role` has the id, without a reference,
 * as it can also be `admin` or `visitor`.
 */
export const roles = cmsSchema.table('roles', {
	id: text('id').primaryKey(),
	name: text('name').notNull().unique(),
	/** As in `core/permissions.ts`. Can have some for collections that are no longer in the config. */
	permissions: jsonb('permissions').$type<string[]>().notNull(),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
});

/** People who can create an account. They are deleted once they do. */
export const invitations = cmsSchema.table('invitations', {
	id: uuid('id').primaryKey().defaultRandom(),
	email: text('email').notNull().unique(),
	role: text('role').notNull(),
	/** Not the token itself: whoever reads the database could use it to get in. */
	tokenHash: text('token_hash').notNull().unique(),
	expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
});

/** Visitors who want an account. They have to open the link in the email first. */
export const signUps = cmsSchema.table('sign_ups', {
	email: text('email').primaryKey(),
	/** As above. */
	tokenHash: text('token_hash').notNull().unique(),
	expiresAt: timestamp('expires_at', { withTimezone: true }).notNull()
});

export const pages = cmsSchema.table('pages', {
	id: uuid('id').primaryKey().defaultRandom(),
	path: text('path').notNull().unique(),
	/** The collection whose items it shows, at a path like `/posts/[slug]`. Each has one such page. */
	collection: text('collection').unique(),
	draft: jsonb('draft').$type<StoredPage>().notNull(),
	/** Goes up whenever the content of the draft changes. See `core/revisions.ts`. */
	revision: integer('revision').notNull().default(1),
	/** Who saved that one. Null if a script did, or the user was removed. */
	revisedBy: text('revised_by').references(() => user.id, { onDelete: 'set null' }),
	/** What visitors see. Empty until the page is published. */
	published: jsonb('published').$type<StoredPage>(),
	/** What it should be found for. Only for editors, so it isn't part of the draft. */
	focus: jsonb('focus').$type<SearchFocus>(),
	publishedAt: timestamp('published_at', { withTimezone: true }),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true })
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull()
});

/** What is set once for the whole site, in a single row. */
export const siteSettings = cmsSchema.table(
	'site_settings',
	{
		id: integer('id').primaryKey().default(1),
		/** What visitors get for addresses that lead nowhere. It can't be deleted while it is chosen. */
		notFoundPage: uuid('not_found_page').references(() => pages.id, { onDelete: 'restrict' }),
		/** What they get when something else goes wrong. It can't be deleted either. */
		errorPage: uuid('error_page').references(() => pages.id, { onDelete: 'restrict' }),
		/** The image that the icons of the site are made from. */
		favicon: uuid('favicon').references(() => media.id, { onDelete: 'set null' }),
		/** While it is on, visitors get a message instead of the site. */
		maintenance: boolean('maintenance').notNull().default(false),
		/** The message. Null until one is saved. */
		maintenanceTitle: text('maintenance_title'),
		maintenanceText: text('maintenance_text'),
		/** Whether search engines can list the site. While it is off, no page can turn it on for itself. */
		indexed: boolean('indexed').notNull().default(true),
		/** Whether `robots.txt` asks crawlers that collect texts to train AI models to stay away. */
		blockAiTraining: boolean('block_ai_training').notNull().default(false),
		/** Who runs the site. Null until it is saved. */
		identity: jsonb('identity').$type<SiteIdentity>(),
		logo: uuid('logo').references(() => media.id, { onDelete: 'set null' }),
		/** Where customers can come. Null until they are saved. */
		locations: jsonb('locations').$type<StoredLocation[]>(),
		/** What shared links show for pages without an image of their own. */
		shareImage: uuid('share_image').references(() => media.id, { onDelete: 'set null' }),
		/** What breadcrumbs call the home page. Null until one is saved. */
		homeLabel: text('home_label'),
		/** Whether finished pages are kept in memory, if the app allows it, and for how long at most. */
		cachePages: boolean('cache_pages').notNull().default(true),
		cacheSeconds: integer('cache_seconds').notNull().default(60),
		/** The codes that show search engines whose site it is. */
		googleVerification: text('google_verification'),
		bingVerification: text('bing_verification')
	},
	(table) => [check('site_settings_single_row', sql`${table.id} = 1`)]
);

/**
 * Goes up with everything that changes what visitors see, in a single row. Triggers do that, so that
 * no query can forget it: they are in the migration `page-cache`.
 */
export const liveVersion = cmsSchema.table(
	'live_version',
	{
		id: integer('id').primaryKey().default(1),
		version: bigint('version', { mode: 'number' }).notNull().default(1),
		/** The transaction that raised it last, as each only has to do that once. */
		changedIn: text('changed_in')
	},
	(table) => [check('live_version_single_row', sql`${table.id} = 1`)]
);

/** Shows Google that the site belongs to the service account, in a single row. */
export const searchVerification = cmsSchema.table(
	'search_verification',
	{
		id: integer('id').primaryKey().default(1),
		/** The email of the service account, and what Search Console calls the site. */
		account: text('account').notNull(),
		property: text('property').notNull(),
		/** What the tag on the home page says. Null if Google looks for a DNS record. */
		code: text('code'),
		/** Null until Google found it. */
		verifiedAt: timestamp('verified_at', { withTimezone: true })
	},
	(table) => [check('search_verification_single_row', sql`${table.id} = 1`)]
);

/** The media library, and what visitors uploaded. The files themselves are in the storage. */
export const media = cmsSchema.table('media', {
	id: uuid('id').primaryKey().defaultRandom(),
	/** The first part of the storage keys. Replacing the file changes it, but not the id. */
	folder: uuid('folder').notNull(),
	name: text('name').notNull(),
	alt: text('alt').notNull().default(''),
	/** Only for images: whether it says nothing that needs an alt text. */
	decorative: boolean('decorative').notNull().default(false),
	type: text('type').notNull().default('image/webp'),
	/** Only for images: the largest size, and the widths there is a file for. */
	width: integer('width'),
	height: integer('height'),
	widths: integer('widths').array(),
	/** Only for other files: the last part of the storage key, and the name for downloads. */
	keyName: text('key_name'),
	fileName: text('file_name'),
	/** Bytes of all files together. */
	size: integer('size').notNull(),
	/** Whether a visitor sent it. It isn't in the library then, but in a list of its own. */
	upload: boolean('upload').notNull().default(false),
	/** Who can open it. What isn't public is kept apart in the storage. */
	access: text('access').$type<MediaAccess>().notNull().default('public'),
	/** The user it belongs to. Only the app's code sets it. */
	owner: text('owner').references(() => user.id, { onDelete: 'set null' }),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
});

/** Used for paths without a live page. */
export const redirects = cmsSchema.table('redirects', {
	id: uuid('id').primaryKey().defaultRandom(),
	from: text('from').notNull().unique(),
	/** A path on the site, or a full web address. Null for what is gone for good, and leads nowhere. */
	to: text('to'),
	/** Whether search engines should replace the old address with the new one. */
	permanent: boolean('permanent').notNull().default(true),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
});

/** Blocks whose content is the same on every page that has them. */
export const sharedBlocks = cmsSchema.table('shared_blocks', {
	id: uuid('id').primaryKey().defaultRandom(),
	name: text('name').notNull().unique(),
	draft: jsonb('draft').$type<SharedContent>().notNull(),
	/** Goes up whenever the content of the draft changes. See `core/revisions.ts`. */
	revision: integer('revision').notNull().default(1),
	/** Who saved that one. Null if a script did, or the user was removed. */
	revisedBy: text('revised_by').references(() => user.id, { onDelete: 'set null' }),
	published: jsonb('published').$type<SharedContent>(),
	publishedAt: timestamp('published_at', { withTimezone: true }),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true })
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull()
});

/** The items of all collections. */
export const items = cmsSchema.table(
	'items',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		/** The name of the collection's definition. */
		collection: text('collection').notNull(),
		/** Takes the place of `[slug]` in the path of the collection's page. */
		slug: text('slug').notNull(),
		draft: jsonb('draft').$type<StoredItem>().notNull(),
		/** Goes up whenever the content of the draft changes. See `core/revisions.ts`. */
		revision: integer('revision').notNull().default(1),
		/** Who saved that one. Null if a script did, or the user was removed. */
		revisedBy: text('revised_by').references(() => user.id, { onDelete: 'set null' }),
		published: jsonb('published').$type<StoredItem>(),
		/** The user it belongs to, such as who sent it. Only the app's code sets it. */
		owner: text('owner').references(() => user.id, { onDelete: 'set null' }),
		/** Like that of a page. */
		focus: jsonb('focus').$type<SearchFocus>(),
		/** When it first went live. Publishing it again doesn't change it. */
		publishedAt: timestamp('published_at', { withTimezone: true }),
		/**
		 * When what visitors see last changed, for the sitemap. Null for items that were last published
		 * before it was added.
		 */
		publishedChangedAt: timestamp('published_changed_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull()
	},
	(table) => [
		unique('items_collection_slug_unique').on(table.collection, table.slug),
		// These have the order of the lists, newest first, so that Postgres only reads one page of them.
		index('items_collection_live_idx')
			.on(table.collection, table.createdAt.desc().nullsLast(), table.id)
			.where(sql`${table.published} is not null`),
		index('items_collection_created_at_idx').on(table.collection, table.createdAt, table.id),
		index('items_owner_idx')
			.on(table.owner)
			.where(sql`${table.owner} is not null`)
	]
);

/** Content of each layout, shared by every page that uses it. */
export const layouts = cmsSchema.table('layouts', {
	name: text('name').primaryKey(),
	draft: jsonb('draft').$type<StoredLayout>().notNull(),
	/** Goes up whenever the content of the draft changes. See `core/revisions.ts`. */
	revision: integer('revision').notNull().default(1),
	/** Who saved that one. Null if a script did, or the user was removed. */
	revisedBy: text('revised_by').references(() => user.id, { onDelete: 'set null' }),
	published: jsonb('published').$type<StoredLayout>(),
	publishedAt: timestamp('published_at', { withTimezone: true }),
	updatedAt: timestamp('updated_at', { withTimezone: true })
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull()
});

/** The tabs that have an editor open, for a few seconds after they last said so. */
export const draftTabs = cmsSchema.table('draft_tabs', {
	/** Made up by the tab. */
	tab: text('tab').primaryKey(),
	kind: text('kind').$type<DraftTarget['kind']>().notNull(),
	/** The name of a layout, or the id of anything else. */
	draft: text('draft').notNull(),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	/** It said that it closes. Kept for as long, as what it sent before can arrive after that. */
	closed: boolean('closed').notNull().default(false),
	seenAt: timestamp('seen_at', { withTimezone: true }).defaultNow().notNull()
});
