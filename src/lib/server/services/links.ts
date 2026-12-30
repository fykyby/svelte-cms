import { and, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { findCollection, type CmsConfig } from '../../core/config.js';
import { summarize } from '../../core/fields.js';
import {
	readLinkTarget,
	toLink,
	type LinkPaths,
	type LinkTarget,
	type LinkTargetSummary
} from '../../core/links.js';
import type { Database } from '../db/index.js';
import { items, pages } from '../db/schema.js';
import { getItemPaths, getTemplates } from './item-paths.js';
import type { ContentVersion } from './version.js';

type Reader = Pick<Database, 'select'>;

export type LinkService = ReturnType<typeof createLinkService>;

export function createLinkService(db: Database, config: CmsConfig) {
	return {
		/** What links in a draft lead to, live or not, by the link without its suffix. Those that were deleted are missing. */
		getTargets: (links: string[]): Promise<Map<string, LinkTargetSummary>> =>
			getLinkTargets(db, config, links)
	};
}

/**
 * Where links lead now. Those to pages and items that don't have the `version` are missing: with
 * `published`, those that visitors can't open.
 */
export async function getLinkPaths(
	db: Reader,
	config: CmsConfig,
	links: string[],
	version: ContentVersion
): Promise<LinkPaths> {
	const ids = splitTargets(links);
	const [foundPages, foundItems] = await Promise.all([
		ids.page.length
			? db
					.select({ id: pages.id, path: pages.path })
					.from(pages)
					.where(
						and(inArray(pages.id, ids.page), isNotNull(pages[version]), isNull(pages.collection))
					)
			: [],
		ids.item.length
			? db
					.select({
						id: items.id,
						collection: items.collection,
						slug: items.slug,
						content: items[version]
					})
					.from(items)
					.where(and(inArray(items.id, ids.item), isNotNull(items[version])))
			: []
	]);
	const itemPaths = await getItemPaths(
		db,
		config,
		foundItems.map(({ content, ...item }) => ({ ...item, data: content?.data })),
		await getTemplates(db, [...new Set(foundItems.map(({ collection }) => collection))], version),
		version
	);

	return new Map([
		...foundPages.map(({ id, path }) => [toLink({ kind: 'page', id }), path] as const),
		...foundItems.flatMap(({ id }, index) => {
			const path = itemPaths[index];
			return path === undefined ? [] : [[toLink({ kind: 'item', id }), path] as const];
		})
	]);
}

export async function getLinkTargets(
	db: Reader,
	config: CmsConfig,
	links: string[]
): Promise<Map<string, LinkTargetSummary>> {
	const ids = splitTargets(links);
	const [foundPages, foundItems] = await Promise.all([
		ids.page.length
			? db
					.select({
						id: pages.id,
						path: pages.path,
						title: sql<string>`${pages.draft} ->> 'title'`,
						isLive: sql<boolean>`${pages.published} is not null`
					})
					.from(pages)
					.where(and(inArray(pages.id, ids.page), isNull(pages.collection)))
			: [],
		ids.item.length
			? db
					.select({
						id: items.id,
						slug: items.slug,
						collection: items.collection,
						draft: items.draft,
						published: items.published,
						template: pages.path,
						isLive: sql<boolean>`${items.published} is not null and ${pages.published} is not null`
					})
					.from(items)
					.leftJoin(pages, eq(pages.collection, items.collection))
					.where(inArray(items.id, ids.item))
			: []
	]);

	const itemPaths = await getItemPaths(
		db,
		config,
		foundItems.map(({ collection, slug, draft, published }) => ({
			collection,
			slug,
			data: (published ?? draft).data
		})),
		new Map(
			foundItems.flatMap(({ collection, template }) =>
				template === null ? [] : [[collection, template]]
			)
		)
	);

	return new Map<string, LinkTargetSummary>([
		...foundPages.map(
			({ id, ...page }) => [toLink({ kind: 'page', id }), page] satisfies [string, unknown]
		),
		...foundItems.map(({ id, slug, collection, draft, isLive }, index) => {
			const fields = findCollection(config, collection)?.fields ?? {};
			const path = itemPaths[index] ?? null;
			const summary: LinkTargetSummary = {
				path,
				title: summarize(fields, draft.data) ?? slug,
				isLive: isLive && path !== null,
				collection
			};
			return [toLink({ kind: 'item', id }), summary] satisfies [string, unknown];
		})
	]);
}

function splitTargets(links: string[]): Record<LinkTarget['kind'], string[]> {
	const targets = links.flatMap((link) => readLinkTarget(link) ?? []);
	const pick = (kind: LinkTarget['kind']) => [
		...new Set(targets.filter((target) => target.kind === kind).map(({ id }) => id))
	];
	return { page: pick('page'), item: pick('item') };
}
