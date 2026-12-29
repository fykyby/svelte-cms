import { and, asc, eq, isNotNull, ne, sql } from 'drizzle-orm';
import { ContentError } from '../../core/content.js';
import type { ListQuery, Paginated } from '../../core/pagination.js';
import {
	isLoop,
	parseTarget,
	type RedirectInput,
	type RedirectSummary
} from '../../core/redirects.js';
import type { Database } from '../db/index.js';
import { pages, redirects } from '../db/schema.js';
import { paginate } from '../pagination.js';
import { contains } from '../search.js';
import { isUniqueViolation, PathError } from './errors.js';

export type RedirectService = ReturnType<typeof createRedirectService>;

export function createRedirectService(db: Database) {
	return {
		/** Where a path redirects to. Look for a live page first: pages go before redirects. */
		async resolve(path: string): Promise<string | undefined> {
			const [row] = await db
				.select({ to: redirects.to })
				.from(redirects)
				.where(eq(redirects.from, path));

			return row && parseTarget(row.to)?.href;
		},

		/** The redirects by the path they are for. Searches both ends. */
		list({ search, page }: ListQuery): Promise<Paginated<RedirectSummary>> {
			const filter = contains(search, redirects.from, redirects.to);
			return paginate(page, db.$count(redirects, filter), ({ limit, offset }) =>
				db
					.select({
						id: redirects.id,
						from: redirects.from,
						to: redirects.to,
						unused: sql<boolean>`${pages.id} is not null`
					})
					.from(redirects)
					.leftJoin(pages, and(eq(pages.path, redirects.from), isNotNull(pages.published)))
					.where(filter)
					.orderBy(asc(redirects.from))
					.limit(limit)
					.offset(offset)
			);
		},

		/** Creates a redirect, or changes the one with the id. */
		async save({ redirectId: id, from, to }: RedirectInput): Promise<string> {
			const [page] = await db
				.select({ id: pages.id })
				.from(pages)
				.where(and(eq(pages.path, from), isNotNull(pages.published)));
			if (page) throw new PathError(`There is a live page at "${from}"`);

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

			try {
				const [saved] = id
					? await db
							.update(redirects)
							.set({ from, to })
							.where(eq(redirects.id, id))
							.returning({ id: redirects.id })
					: await db.insert(redirects).values({ from, to }).returning({ id: redirects.id });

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

				const to = page.path;
				if (to === from) throw new ContentError(`The page is still at "${from}"`);

				// The page has this path now. If it moved back here, the old redirect would also cause a loop.
				await tx.delete(redirects).where(eq(redirects.from, to));
				// Redirects to the old path go straight to the new one, instead of through two redirects.
				await tx.update(redirects).set({ to }).where(eq(redirects.to, from));
				await tx
					.insert(redirects)
					.values({ from, to })
					.onConflictDoUpdate({ target: redirects.from, set: { to } });
			});
		},

		async delete(id: string): Promise<void> {
			await db.delete(redirects).where(eq(redirects.id, id));
		}
	};
}
