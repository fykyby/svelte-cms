import { and, asc, eq, isNotNull, like, ne, or, sql } from 'drizzle-orm';
import { m } from '../../paraglide/messages.js';
import type { CmsConfig } from '../../core/config.js';
import { ContentError } from '../../core/content.js';
import { findPathRelations } from '../../core/item-paths.js';
import type { ListQuery, Paginated } from '../../core/pagination.js';
import { normalizePath } from '../../core/paths.js';
import {
	fillTarget,
	findMissingRelations,
	findRedirects,
	isLoop,
	parseTarget,
	type MatchedRedirect,
	type RedirectEnds,
	type RedirectInput,
	type RedirectSummary,
	type RedirectTarget,
	type RedirectType,
	type ResolvedRedirect
} from '../../core/redirects.js';
import { hasQuery, isWildcardPath, splitAddress } from '../../core/redirect-paths.js';
import type { Database } from '../db/index.js';
import { items, pages, redirects } from '../db/schema.js';
import { paginate } from '../pagination.js';
import { contains } from '../search.js';
import { sortBy } from '../sorting.js';
import { isUniqueViolation, PathError } from './errors.js';
import { findItemPaths, getItemPaths, getTemplates, matchItems } from './item-paths.js';

export type RedirectService = ReturnType<typeof createRedirectService>;

export function createRedirectService(db: Database, config: CmsConfig) {
	return {
		resolve,
		resolveQuery,

		/**
		 * The path that a page or item had, if nothing answers there anymore. Undefined for one that
		 * wasn't live.
		 */
		async findGone(path: string | undefined): Promise<string | undefined> {
			if (path === undefined || (await isTaken(path)) || (await resolve(path))) return;
			return path;
		},

		/** The redirects, by the path they are for if there is no other order. Searches both ends. */
		async list({ search, page, sort }: ListQuery): Promise<Paginated<RedirectSummary>> {
			const filter = contains(search, redirects.from, redirects.to);
			const list = await paginate(page, db.$count(redirects, filter), ({ limit, offset }) =>
				db
					.select({
						id: redirects.id,
						from: redirects.from,
						to: redirects.to,
						permanent: redirects.permanent,
						unused: sql<boolean>`${pages.id} is not null`
					})
					.from(redirects)
					.leftJoin(pages, and(eq(pages.path, redirects.from), isNotNull(pages.published)))
					.where(filter)
					.orderBy(
						...sortBy(sort, {
							from: redirects.from,
							to: redirects.to,
							// As in the alphabet.
							type: sql`case when ${redirects.to} is null then 0 when ${redirects.permanent} then 1 else 2 end`
						}),
						asc(redirects.from)
					)
					.limit(limit)
					.offset(offset)
			);
			const itemPaths = await findItemPaths(
				db,
				config,
				list.items.map(({ from }) => from)
			);
			return {
				...list,
				items: list.items.map(({ unused, permanent, ...row }) => ({
					...row,
					unused: unused || itemPaths.has(row.from),
					type: toType({ to: row.to, permanent })
				}))
			};
		},

		/** Creates a redirect, or changes the one with the id. */
		async save({ redirectId: id, from, type, ...input }: RedirectInput): Promise<string> {
			const to = type === 'gone' ? null : input.to;
			if (await isTaken(from)) throw new PathError(m.there_is_a_live_page_at({ from }));

			if (to !== null && parseTarget(to)?.address === from) {
				throw new ContentError(m.a_redirect_must_lead_to_a_different());
			}

			const [missing] = findMissingRelations({ from, to });
			if (to !== null && missing !== undefined && !(await findCollectionAt(to))) {
				throw new ContentError(m.doesnt_say_what_is_and_no_page({ from, missing, to: to ?? '' }));
			}

			const others = await db
				.select({ from: redirects.from, to: redirects.to })
				.from(redirects)
				.where(id ? ne(redirects.id, id) : undefined);
			if (isLoop({ from, to }, others)) {
				throw new ContentError(m.leads_back_to_so_this_would_never({ to: to ?? '', from }));
			}

			const values = { from, to, permanent: type !== 'temporary' };
			try {
				const [saved] = id
					? await db
							.update(redirects)
							.set(values)
							.where(eq(redirects.id, id))
							.returning({ id: redirects.id })
					: await db.insert(redirects).values(values).returning({ id: redirects.id });

				if (!saved) throw new ContentError(m.this_redirect_no_longer_exists());
				return saved.id;
			} catch (error) {
				if (isUniqueViolation(error)) {
					throw new PathError(m.there_is_already_a_redirect_from({ from }));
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
				if (!page) throw new ContentError(m.this_page_no_longer_exists());

				await follow(tx, from, page.path);
			});
		},

		/** Does the same for an item of a collection. */
		async followItem(itemId: string, from: string): Promise<void> {
			await db.transaction(async (tx) => {
				const [item] = await tx
					.select({
						collection: items.collection,
						slug: items.slug,
						draft: items.draft,
						published: items.published,
						template: pages.path
					})
					.from(items)
					.innerJoin(pages, eq(pages.collection, items.collection))
					.where(eq(items.id, itemId));
				if (!item) throw new ContentError(m.this_item_no_longer_has_a_page());

				const { collection, slug, draft, published, template } = item;
				const [path] = await getItemPaths(
					tx,
					config,
					[{ collection, slug, data: (published ?? draft).data }],
					new Map([[collection, template]])
				);
				if (path === undefined) {
					throw new ContentError(m.an_item_that_is_part_of_its());
				}
				await follow(tx, from, path);
			});
		},

		async delete(id: string): Promise<void> {
			await db.delete(redirects).where(eq(redirects.id, id));
		}
	};

	/**
	 * Where a path redirects to. Look for a live page first: pages go before redirects.
	 * An address with other relations than those that an item has now leads to the item.
	 */
	async function resolve(path: string): Promise<ResolvedRedirect | undefined> {
		// There are few for all items of a collection, and they are matched here.
		const rows = await db
			.select({ from: redirects.from, to: redirects.to, permanent: redirects.permanent })
			.from(redirects)
			.where(
				or(eq(redirects.from, path), like(redirects.from, '%/[slug]'), like(redirects.from, '%/*'))
			);

		const isWide = ({ redirect }: MatchedRedirect<RedirectEnds>) => isWildcardPath(redirect.from);
		const matches = findRedirects(path, rows);
		return (
			(await findFirst(matches.filter((match) => !isWide(match)))) ??
			// It knows the item, and `/blog/*` only where it was.
			(await findMovedItem(path)) ??
			(await findFirst(matches.filter(isWide)))
		);
	}

	/**
	 * Where a redirect from something like `/?p=123` leads. These go before live pages, as there is one
	 * at the path itself.
	 */
	async function resolveQuery(url: URL): Promise<ResolvedRedirect | undefined> {
		if (!url.search) return;
		let path;
		try {
			path = normalizePath(decodeURI(url.pathname));
		} catch {
			// A stray `%`.
			return;
		}
		const rows = await db
			.select({ from: redirects.from, to: redirects.to, permanent: redirects.permanent })
			.from(redirects)
			.where(sql`starts_with(${redirects.from}, ${`${path}?`})`);
		return findFirst(findRedirects(path + url.search, rows));
	}

	/** The first redirect that leads somewhere, or says that nothing is there anymore. */
	async function findFirst(
		matches: MatchedRedirect<RedirectEnds & { permanent: boolean }>[]
	): Promise<ResolvedRedirect | undefined> {
		for (const match of matches) {
			if (match.redirect.to === null) return { type: 'gone' };
			const target = await findTarget(match);
			const type = match.redirect.permanent ? 'permanent' : 'temporary';
			if (target) return { href: target.href, type };
		}
	}

	/** Whether a live page or item is at a path. */
	async function isTaken(path: string): Promise<boolean> {
		if (hasQuery(path) || isWildcardPath(path)) return false;
		const [page] = await db
			.select({ id: pages.id })
			.from(pages)
			.where(and(eq(pages.path, path), isNotNull(pages.published)));
		return !!page || (await findItemPaths(db, config, [path])).has(path);
	}

	/** The collection whose page has a path like `/[category]/[slug]`, live or not. */
	async function findCollectionAt(target: string): Promise<string | undefined> {
		const [page] = await db
			.select({ collection: pages.collection })
			.from(pages)
			.where(eq(pages.path, normalizePath(splitAddress(target).path)));
		return page?.collection ?? undefined;
	}

	/**
	 * Where a redirect leads. If it is to the page of a collection, the item says what its relations
	 * are: the old address may not have them, or have those from before.
	 */
	async function findTarget({
		redirect,
		values
	}: MatchedRedirect<RedirectEnds>): Promise<RedirectTarget | undefined> {
		const slug = values?.get('slug');
		if (slug === undefined || redirect.to === null || !findPathRelations(redirect.to).length) {
			return fillTarget({ redirect, values });
		}

		const { path: written, suffix } = splitAddress(redirect.to);
		const template = normalizePath(written);
		const templates = await getTemplates(db);
		const collection = [...templates].find(([, path]) => path === template)?.[0];
		if (collection === undefined) return fillTarget({ redirect, values });

		const [item] = await db
			.select({ published: items.published })
			.from(items)
			.where(
				and(eq(items.collection, collection), eq(items.slug, slug), isNotNull(items.published))
			);
		const [path] = item
			? await getItemPaths(
					db,
					config,
					[{ collection, slug, data: item.published?.data }],
					templates
				)
			: [];
		return path === undefined ? undefined : parseTarget(path + suffix);
	}

	/** Temporary, as an item can get the relations back that it had before. */
	async function findMovedItem(path: string): Promise<ResolvedRedirect | undefined> {
		const matches = await matchItems(db, config, [path]);
		// It is there, so what is missing is something else, such as a page of a list on it.
		if (matches.some((match) => match.path === path)) return;
		const target = matches.find((match) => match.path !== undefined)?.path;
		return target === undefined ? undefined : { href: encodeURI(target), type: 'temporary' };
	}
}

async function follow(
	tx: Pick<Database, 'delete' | 'update' | 'insert'>,
	from: string,
	to: string
): Promise<void> {
	if (to === from) throw new ContentError(m.the_page_is_still_at({ from }));

	// The page has this path now. If it moved back here, the old redirect would also cause a loop.
	await tx.delete(redirects).where(eq(redirects.from, to));
	// Redirects to the old path go straight to the new one, instead of through two redirects.
	await tx.update(redirects).set({ to }).where(eq(redirects.to, from));
	await tx
		.insert(redirects)
		.values({ from, to })
		.onConflictDoUpdate({ target: redirects.from, set: { to, permanent: true } });
}

const toType = ({ to, permanent }: { to: string | null; permanent: boolean }): RedirectType => {
	if (to === null) return 'gone';
	return permanent ? 'permanent' : 'temporary';
};
