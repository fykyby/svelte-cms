import { and, inArray, notInArray, or, sql, type Column, type SQL } from 'drizzle-orm';
import { m } from '../../paraglide/messages.js';
import { getItemLabel, getLabel } from '../../core/labels.js';
import { findCollection, findPublicCollection, type CmsConfig } from '../../core/config.js';
import { requireCollection } from '../../core/content.js';
import { findMediaIds, summarize } from '../../core/fields.js';
import type { GuardedCollection } from '../../core/permissions.js';
import type { UploadHolder } from '../../core/uploads.js';
import type { Usage } from '../../core/usage.js';
import type { Database } from '../db/index.js';
import { items, layouts, pages, sharedBlocks, siteSettings } from '../db/schema.js';

/** The files that are chosen in the SEO settings. */
const SEO_IMAGES = [siteSettings.logo, siteSettings.shareImage];
/** Those of the whole site. */
const SITE_IMAGES = [siteSettings.favicon, ...SEO_IMAGES];

/** Whether someone can see the items of a collection. */
export type IsVisible = (collection: GuardedCollection) => boolean;

/**
 * Where files, items or pages are used, apart from links between them. Their ids are unique, so they
 * can be searched for as text. With `publicOnly`, private items are left out. Those that aren't
 * `isVisible` to who asks are only mentioned.
 */
export async function findUsage(
	db: Pick<Database, 'select' | '$count'>,
	config: CmsConfig,
	ids: string[],
	{
		publicOnly = false,
		isVisible = () => true
	}: { publicOnly?: boolean; isVisible?: IsVisible } = {}
): Promise<Usage> {
	const find = publicOnly ? findPublicCollection : findCollection;
	const uses = (content: typeof pages | typeof layouts | typeof sharedBlocks | typeof items) =>
		or(
			...ids.map(
				(id): SQL =>
					sql`concat(${content.draft}::text, ${content.published}::text) like ${`%${id}%`}`
			)
		);

	const [usedPages, usedLayouts, usedShared, usedItems, usedSettings, usedSeoSettings] =
		await Promise.all([
			db
				.select({ path: pages.path })
				.from(pages)
				.where(and(uses(pages), notInArray(pages.id, ids)))
				.orderBy(pages.path),
			db.select({ name: layouts.name }).from(layouts).where(uses(layouts)),
			db
				.select({ name: sharedBlocks.name })
				.from(sharedBlocks)
				.where(uses(sharedBlocks))
				.orderBy(sharedBlocks.name),
			db
				.select({ collection: items.collection, slug: items.slug, draft: items.draft })
				.from(items)
				.where(and(uses(items), notInArray(items.id, ids)))
				.orderBy(items.collection, items.slug),
			db.$count(siteSettings, inArray(siteSettings.favicon, ids)),
			db.$count(siteSettings, or(...SEO_IMAGES.map((image) => inArray(image, ids))))
		]);
	const names = new Set(usedLayouts.map(({ name }) => name));

	return {
		pages: usedPages.map(({ path }) => path),
		layouts: config.layouts
			.filter(({ definition }) => names.has(definition.name))
			.map(({ definition }) => getLabel(definition)),
		sharedBlocks: usedShared.map(({ name }) => name),
		items: [
			...new Set(
				usedItems.flatMap((item) => {
					const collection = find(config, item.collection);
					if (!collection) return [];
					return isVisible(collection) ? describeItem(config, item) : m.private_item();
				})
			)
		],
		siteSettings: usedSettings > 0,
		seoSettings: usedSeoSettings > 0
	};
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/**
 * Whether anything uses the file with an id, by the same rules as `findUsage`. For filtering whole
 * lists: it collects the ids in all content once, instead of searching the content for each file.
 */
export function isMentioned(id: Column): SQL {
	const mentions = [pages, layouts, sharedBlocks, items].map(
		(table) =>
			sql`select (regexp_matches(concat_ws(' ', ${table.draft}::text, ${table.published}::text), ${UUID}::text, 'g'))[1] from ${table}`
	);
	const siteImages = SITE_IMAGES.map(
		(image) => sql`select ${image}::text from ${siteSettings} where ${image} is not null`
	);
	return sql`(${id}::text in (${sql.join([...mentions, ...siteImages], sql` union all `)}))`;
}

/** The items that have each of these files, drafts included, as far as someone can see them. */
export async function findHolders(
	db: Database,
	config: CmsConfig,
	ids: string[],
	isVisible: IsVisible
): Promise<Map<string, UploadHolder[]>> {
	const holders = new Map<string, UploadHolder[]>();
	if (!ids.length) return holders;
	const rows = await db
		.select()
		.from(items)
		.where(sql`concat(${items.draft}::text, ${items.published}::text) ~ ${ids.join('|')}`)
		.orderBy(items.createdAt);

	for (const { id, collection, slug, draft, published } of rows) {
		const definition = findCollection(config, collection);
		if (!definition || !isVisible(definition)) continue;
		const { fields } = definition;
		const title = summarize(fields, draft.data) ?? slug;
		const files = [draft, published].flatMap((content) =>
			content ? findMediaIds(fields, content.data) : []
		);
		for (const file of new Set(files)) {
			holders.set(file, [...(holders.get(file) ?? []), { id, collection, title }]);
		}
	}
	return holders;
}

/** Names items in messages, such as `Post “Hello”`. */
export function describeItem(
	config: CmsConfig,
	{ collection, slug, draft }: Pick<typeof items.$inferSelect, 'collection' | 'slug' | 'draft'>
): string {
	const definition = requireCollection(config, collection);
	return m.item_named({
		label: getItemLabel(definition),
		title: summarize(definition.fields, draft.data) ?? slug
	});
}
