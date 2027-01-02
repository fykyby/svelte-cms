import { and, desc, eq, inArray, ne, sql, type SQL } from 'drizzle-orm';
import { m } from '../../paraglide/messages.js';
import { getLabel } from '../../core/labels.js';
import { findCollection, findLayout, type CmsConfig } from '../../core/config.js';
import type {
	ChangedContent,
	ContentCount,
	ContentGroup,
	ContentOverview,
	UnpublishedStatus
} from '../../core/dashboard.js';
import { summarize } from '../../core/fields.js';
import type { PageStatus } from '../../core/page-settings.js';
import type { Database } from '../db/index.js';
import { items, layouts, media, pages, sharedBlocks, user } from '../db/schema.js';
import { itemStatus } from './items.js';
import { layoutStatus } from './layouts.js';
import { pageStatus } from './pages.js';
import { sharedBlockStatus } from './shared-blocks.js';
import type { IsVisible } from './usage.js';

export type DashboardService = ReturnType<typeof createDashboardService>;

/** How many of the last changes it shows. */
const MAX_LATEST = 6;

export function createDashboardService(db: Database, config: CmsConfig) {
	const collections = config.collections ?? [];
	// What private collections have is often personal, such as messages, and never published.
	const isPublicItem = inArray(
		items.collection,
		collections.filter((collection) => !collection.private).map(({ name }) => name)
	);
	const isKnownLayout = inArray(
		layouts.name,
		config.layouts.map(({ definition }) => definition.name)
	);

	return {
		/** How much content there is, what visitors don't see of it yet, and what was last changed. */
		async getOverview(
			isVisible: IsVisible,
			{ privateFiles }: { privateFiles: boolean }
		): Promise<ContentOverview> {
			const [counts, files, latest] = await Promise.all([
				countAll(isVisible),
				db.$count(
					media,
					and(eq(media.upload, false), privateFiles ? undefined : ne(media.access, 'private'))
				),
				findLatest()
			]);
			return { counts, files, latest };
		}
	};

	async function countAll(isVisible: IsVisible): Promise<ContentCount[]> {
		const [ofPages, ofItems, ofSharedBlocks, ofLayouts] = await Promise.all([
			db.select(countBy(pageStatus)).from(pages),
			db
				.select({ collection: items.collection, ...countBy(itemStatus) })
				.from(items)
				.groupBy(items.collection),
			db.select(countBy(sharedBlockStatus)).from(sharedBlocks),
			db.select(countBy(layoutStatus)).from(layouts).where(isKnownLayout)
		]);
		const toCount = (
			group: ContentGroup,
			label: string,
			row: (Record<UnpublishedStatus, number> & { total: number }) | undefined,
			isPrivate = false
		): ContentCount => ({
			...group,
			label,
			isPrivate,
			total: row?.total ?? 0,
			draft: row?.draft ?? 0,
			changed: row?.changed ?? 0
		});

		return [
			toCount({ kind: 'page' }, m.pages(), ofPages[0]),
			...collections.filter(isVisible).map((found) =>
				toCount(
					{ kind: 'item', collection: found.name },
					getLabel(found),
					ofItems.find(({ collection }) => collection === found.name),
					found.private
				)
			),
			toCount({ kind: 'sharedBlock' }, m.shared_blocks(), ofSharedBlocks[0]),
			// Those without any content yet have no row.
			{ ...toCount({ kind: 'layout' }, m.layouts(), ofLayouts[0]), total: config.layouts.length }
		];
	}

	async function findLatest(): Promise<ChangedContent[]> {
		const [ofPages, ofItems, ofSharedBlocks, ofLayouts] = await Promise.all([
			db
				.select({
					id: pages.id,
					title: pages.path,
					status: pageStatus,
					updatedAt: pages.updatedAt,
					savedBy: user.name
				})
				.from(pages)
				.leftJoin(user, eq(user.id, pages.revisedBy))
				.orderBy(desc(pages.updatedAt))
				.limit(MAX_LATEST),
			db
				.select({
					id: items.id,
					collection: items.collection,
					slug: items.slug,
					draft: items.draft,
					status: itemStatus,
					updatedAt: items.updatedAt,
					savedBy: user.name
				})
				.from(items)
				.leftJoin(user, eq(user.id, items.revisedBy))
				.where(isPublicItem)
				.orderBy(desc(items.updatedAt))
				.limit(MAX_LATEST),
			db
				.select({
					id: sharedBlocks.id,
					title: sharedBlocks.name,
					status: sharedBlockStatus,
					updatedAt: sharedBlocks.updatedAt,
					savedBy: user.name
				})
				.from(sharedBlocks)
				.leftJoin(user, eq(user.id, sharedBlocks.revisedBy))
				.orderBy(desc(sharedBlocks.updatedAt))
				.limit(MAX_LATEST),
			db
				.select({
					id: layouts.name,
					status: layoutStatus,
					updatedAt: layouts.updatedAt,
					savedBy: user.name
				})
				.from(layouts)
				.leftJoin(user, eq(user.id, layouts.revisedBy))
				.where(isKnownLayout)
				.orderBy(desc(layouts.updatedAt))
				.limit(MAX_LATEST)
		]);

		return [
			...ofPages.map((row) => ({ ...row, kind: 'page' as const, label: m.page() })),
			...ofItems.map(({ slug, draft, ...row }) => {
				const collection = findCollection(config, row.collection);
				return {
					...row,
					kind: 'item' as const,
					label: collection ? getLabel(collection) : row.collection,
					title: summarize(collection?.fields ?? {}, draft.data) ?? slug
				};
			}),
			...ofSharedBlocks.map((row) => ({
				...row,
				kind: 'sharedBlock' as const,
				label: m.shared_block_label()
			})),
			...ofLayouts.map((row) => {
				const layout = findLayout(config, row.id);
				return {
					...row,
					kind: 'layout' as const,
					label: m.layout_label(),
					title: layout ? getLabel(layout.definition) : row.id
				};
			})
		]
			.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
			.slice(0, MAX_LATEST);
	}
}

const countBy = (status: SQL<PageStatus>) => ({
	total: sql<number>`count(*)::int`,
	draft: sql<number>`(count(*) filter (where ${status} = 'draft'))::int`,
	changed: sql<number>`(count(*) filter (where ${status} = 'changed'))::int`
});
