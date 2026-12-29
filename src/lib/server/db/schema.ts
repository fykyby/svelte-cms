import { jsonb, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { StoredLayout, StoredPage } from '../../core/content.js';
import { cmsSchema } from './cms-schema.js';

export { cmsSchema };
export * from './auth.schema.js';

export const pages = cmsSchema.table('pages', {
	id: uuid('id').primaryKey().defaultRandom(),
	path: text('path').notNull().unique(),
	draft: jsonb('draft').$type<StoredPage>().notNull(),
	/** What visitors see. Empty until the page is published. */
	published: jsonb('published').$type<StoredPage>(),
	publishedAt: timestamp('published_at', { withTimezone: true }),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true })
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull()
});

/** Used for paths without a live page. */
export const redirects = cmsSchema.table('redirects', {
	id: uuid('id').primaryKey().defaultRandom(),
	from: text('from').notNull().unique(),
	/** A path on the site, or a full web address. */
	to: text('to').notNull(),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
});

/** Content of each layout, shared by every page that uses it. */
export const layouts = cmsSchema.table('layouts', {
	name: text('name').primaryKey(),
	draft: jsonb('draft').$type<StoredLayout>().notNull(),
	published: jsonb('published').$type<StoredLayout>(),
	publishedAt: timestamp('published_at', { withTimezone: true }),
	updatedAt: timestamp('updated_at', { withTimezone: true })
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull()
});
