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
import { fillTemplatePath } from '../../core/slugs.js';
import type { Database } from '../db/index.js';
import { items, pages } from '../db/schema.js';

type Reader = Pick<Database, 'select'>;

export type LinkService = ReturnType<typeof createLinkService>;

export function createLinkService(db: Database, config: CmsConfig) {
	return {
		/** What links in a draft lead to, live or not, by the link without its suffix. Those that were deleted are missing. */
		getTargets: (links: string[]): Promise<Map<string, LinkTargetSummary>> =>
			getLinkTargets(db, config, links)
	};
}

/** Where links lead now. Those to pages and items that visitors can't open are missing. */
export async function getLinkPaths(db: Reader, links: string[]): Promise<LinkPaths> {
	const ids = splitTargets(links);
	const [foundPages, foundItems] = await Promise.all([
		ids.page.length
			? db
					.select({ id: pages.id, path: pages.path })
					.from(pages)
					.where(
						and(inArray(pages.id, ids.page), isNotNull(pages.published), isNull(pages.collection))
					)
			: [],
		ids.item.length
			? db
					.select({ id: items.id, slug: items.slug, template: pages.path })
					.from(items)
					.innerJoin(pages, eq(pages.collection, items.collection))
					.where(
						and(inArray(items.id, ids.item), isNotNull(items.published), isNotNull(pages.published))
					)
			: []
	]);

	return new Map([
		...foundPages.map(({ id, path }) => [toLink({ kind: 'page', id }), path] as const),
		...foundItems.map(
			({ id, slug, template }) =>
				[toLink({ kind: 'item', id }), fillTemplatePath(template, slug)] as const
		)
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
						template: pages.path,
						isLive: sql<boolean>`${items.published} is not null and ${pages.published} is not null`
					})
					.from(items)
					.leftJoin(pages, eq(pages.collection, items.collection))
					.where(inArray(items.id, ids.item))
			: []
	]);

	return new Map<string, LinkTargetSummary>([
		...foundPages.map(
			({ id, ...page }) => [toLink({ kind: 'page', id }), page] satisfies [string, unknown]
		),
		...foundItems.map(({ id, slug, collection, draft, template, isLive }) => {
			const fields = findCollection(config, collection)?.fields ?? {};
			const summary: LinkTargetSummary = {
				path: template === null ? null : fillTemplatePath(template, slug),
				title: summarize(fields, draft.data) ?? slug,
				isLive,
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
