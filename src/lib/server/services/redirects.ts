import { and, asc, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import { ContentError } from '../../core/content.js';
import type { ListQuery, Paginated } from '../../core/pagination.js';
import {
	isLoop,
	parseTarget,
	resolveTarget,
	type RedirectInput,
	type RedirectSummary,
	type RedirectType
} from '../../core/redirects.js';
import { fillTemplatePath, matchTemplatePath } from '../../core/slugs.js';
import type { Database } from '../db/index.js';
import { items, pages, redirects } from '../db/schema.js';
import { paginate } from '../pagination.js';
import { contains } from '../search.js';
import { isUniqueViolation, PathError } from './errors.js';
import { itemIsLiveAt } from './live-items.js';

export type RedirectService = ReturnType<typeof createRedirectService>;

export function createRedirectService(db: Database) {
	return {
		/** Where a path redirects to. Look for a live page first: pages go before redirects. */
		async resolve(path: string): Promise<{ href: string; type: RedirectType } | undefined> {
			const template = matchTemplatePath(path)?.template;
			const rows = await db
				.select({ from: redirects.from, to: redirects.to, permanent: redirects.permanent })
				.from(redirects)
				.where(inArray(redirects.from, template ? [path, template] : [path]));

			const target = resolveTarget(path, (from) => rows.find((row) => row.from === from)?.to);
			// One for exactly this path goes first, as in `resolveTarget`.
			const used = rows.find((row) => row.from === path) ?? rows[0];
			return target && used && { href: target.href, type: toType(used.permanent) };
		},

		/** The redirects by the path they are for. Searches both ends. */
		async list({ search, page }: ListQuery): Promise<Paginated<RedirectSummary>> {
			const filter = contains(search, redirects.from, redirects.to);
			const list = await paginate(page, db.$count(redirects, filter), ({ limit, offset }) =>
				db
					.select({
						id: redirects.id,
						from: redirects.from,
						to: redirects.to,
						permanent: redirects.permanent,
						unused: sql<boolean>`${pages.id} is not null or ${itemIsLiveAt(redirects.from)}`
					})
					.from(redirects)
					.leftJoin(pages, and(eq(pages.path, redirects.from), isNotNull(pages.published)))
					.where(filter)
					.orderBy(asc(redirects.from))
					.limit(limit)
					.offset(offset)
			);
			return {
				...list,
				items: list.items.map(({ permanent, ...row }) => ({ ...row, type: toType(permanent) }))
			};
		},

		/** Creates a redirect, or changes the one with the id. */
		async save({ redirectId: id, from, to, type }: RedirectInput): Promise<string> {
			const [page] = await db
				.select({ id: pages.id })
				.from(pages)
				.where(and(eq(pages.path, from), isNotNull(pages.published)));
			const [item] = await db.select({ isLive: itemIsLiveAt(from) }).from(sql`(select 1) as one`);
			if (page || item?.isLive) throw new PathError(`There is a live page at "${from}"`);

			if (parseTarget(to)?.path === from) {
				throw new ContentError('A redirect must lead to a different path');
			}

			const others = await db
				.select({ from: redirects.from, to: redirects.to })
				.from(redirects)
				.where(id ? ne(redirects.id, id) : undefined);
			if (isLoop({ from, to }, others)) {
				throw new ContentError(`"${to}" leads back to "${from}", so this would never end`);
			}

			const values = { from, to, permanent: type === 'permanent' };
			try {
				const [saved] = id
					? await db
							.update(redirects)
							.set(values)
							.where(eq(redirects.id, id))
							.returning({ id: redirects.id })
					: await db.insert(redirects).values(values).returning({ id: redirects.id });

				if (!saved) throw new ContentError('This redirect no longer exists');
				return saved.id;
			} catch (error) {
				if (isUniqueViolation(error)) {
					throw new PathError(`There is already a redirect from "${from}"`);
				}
				throw error;
			}
		},

		/** Sends visitors from the path a page had to the one it has now. */
		async followPage(pageId: string, from: string): Promise<void> {
			await db.transaction(async (tx) => {
				const [page] = await tx
					.select({ path: pages.path })
					.from(pages)
					.where(eq(pages.id, pageId));
				if (!page) throw new ContentError('This page no longer exists');

				await follow(tx, from, page.path);
			});
		},

		/** Does the same for an item of a collection. */
		async followItem(itemId: string, from: string): Promise<void> {
			await db.transaction(async (tx) => {
				const [item] = await tx
					.select({ slug: items.slug, path: pages.path })
					.from(items)
					.innerJoin(pages, eq(pages.collection, items.collection))
					.where(eq(items.id, itemId));
				if (!item) throw new ContentError('This item no longer has a page');

				await follow(tx, from, fillTemplatePath(item.path, item.slug));
			});
		},

		async delete(id: string): Promise<void> {
			await db.delete(redirects).where(eq(redirects.id, id));
		}
	};
}

async function follow(
	tx: Pick<Database, 'delete' | 'update' | 'insert'>,
	from: string,
	to: string
): Promise<void> {
	if (to === from) throw new ContentError(`The page is still at "${from}"`);

	// The page has this path now. If it moved back here, the old redirect would also cause a loop.
	await tx.delete(redirects).where(eq(redirects.from, to));
	// Redirects to the old path go straight to the new one, instead of through two redirects.
	await tx.update(redirects).set({ to }).where(eq(redirects.to, from));
	await tx
		.insert(redirects)
		.values({ from, to })
		.onConflictDoUpdate({ target: redirects.from, set: { to, permanent: true } });
}

const toType = (permanent: boolean): RedirectType => (permanent ? 'permanent' : 'temporary');
