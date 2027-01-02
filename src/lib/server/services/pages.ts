import { and, asc, eq, exists, inArray, isNotNull, isNull, not, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import {
	findBlock,
	findCollection,
	findLayout,
	findPublicCollection,
	type CmsConfig
} from '../../core/config.js';
import {
	checkItemBlocks,
	ContentError,
	findInPage,
	findPageLists,
	findPageOptions,
	findSharedIds,
	insertShared,
	readDraftBlocks,
	stampShared,
	readPage,
	validateDraft,
	validatePage,
	validatePageSettings,
	type PageBlock,
	type PageContent,
	type PageInput,
	type PageItem,
	type StoredLayout,
	type StoredPage
} from '../../core/content.js';
import {
	findMediaIds,
	findTargetLinks,
	type Fields,
	type FindInFields
} from '../../core/fields.js';
import {
	findPathRelationProblem,
	isTemplatePath,
	findTemplatePathProblem
} from '../../core/item-paths.js';
import type { CollectionDefinition } from '../../core/definitions.js';
import { showItem } from '../../core/items.js';
import { isSame } from '../../core/merge.js';
import type { PageDraft } from '../../core/page-draft.js';
import type { ListPagesQuery } from '../../core/page-lists.js';
import type { PageHead, PageSettings, PageStatus, PageSummary } from '../../core/page-settings.js';
import type { Paginated } from '../../core/pagination.js';
import type { PagePreview } from '../../core/preview.js';
import { normalizePath } from '../../core/paths.js';
import { findReferences } from '../../core/relations.js';
import type { DraftResult } from '../../core/revisions.js';
import type { Usage } from '../../core/usage.js';
import type { ListParams } from '../../core/visitors.js';
import type { Database } from '../db/index.js';
import { layouts, pages, siteSettings } from '../db/schema.js';
import { paginate } from '../pagination.js';
import { contains } from '../search.js';
import { sortBy, statusRank } from '../sorting.js';
import { findBreadcrumbs } from './breadcrumbs.js';
import { isUniqueViolation, notLive, PathError } from './errors.js';
import { matchItems } from './item-paths.js';
import { loadLists, loadOptions, loadRelated, toLiveItem } from './live-items.js';
import { getLinkPaths } from './links.js';
import { findPagePreview } from './preview-targets.js';
import type { MediaService } from './media.js';
import {
	getSharedContents,
	getSharedInfo,
	hasBlock,
	holdShared,
	publishNewShared
} from './shared-blocks.js';
import { checkFiles } from './usable-files.js';
import { findUsage, type IsVisible } from './usage.js';
import type { ContentVersion } from './version.js';

export type PageService = ReturnType<typeof createPageService>;

/** Pages saved before they had these must not count as changed once they are saved with the defaults. */
const comparable = (content: AnyPgColumn) =>
	sql`'{"description": "", "index": true, "loginRequired": false, "skipCache": false, "image": ""}'::jsonb || ${content}`;

export const getPageStatus = ({ draft, published }: Record<'draft' | 'published', AnyPgColumn>) =>
	sql<PageStatus>`case
	when ${published} is null then 'draft'
	when (${comparable(published)}) = (${comparable(draft)}) then 'published'
	else 'changed'
end`;

export const pageStatus = getPageStatus(pages);

const summary = {
	id: pages.id,
	path: pages.path,
	collection: pages.collection,
	title: sql<string>`${pages.draft} ->> 'title'`,
	description: sql<string>`coalesce(${pages.draft} ->> 'description', '')`,
	layout: sql<string>`${pages.draft} ->> 'layout'`,
	index: sql<boolean>`coalesce((${pages.draft} ->> 'index')::boolean, true)`,
	loginRequired: sql<boolean>`coalesce((${pages.draft} ->> 'loginRequired')::boolean, false)`,
	skipCache: sql<boolean>`coalesce((${pages.draft} ->> 'skipCache')::boolean, false)`,
	image: sql<string>`coalesce(${pages.draft} ->> 'image', '')`,
	status: pageStatus,
	createdAt: pages.createdAt,
	updatedAt: pages.updatedAt,
	liveUpdatedAt: pages.publishedAt
};

/** How old the page for errors can be that visitors get while the database can't be reached. */
const KEEP_ERROR_PAGE_MS = 60_000;

type PageChanges = Omit<Partial<typeof pages.$inferInsert>, 'revision'> & { revision?: SQL };

/** For everything that changes the blocks of a draft. `by` is the id of the user. */
const revise = (by?: string) => ({ revision: sql`${pages.revision} + 1`, revisedBy: by ?? null });

const isChosenAs = (db: Pick<Database, 'select'>, setting: 'notFoundPage' | 'errorPage'): SQL =>
	exists(
		db.select({ id: siteSettings.id }).from(siteSettings).where(eq(siteSettings[setting], pages.id))
	);

/**
 * Whether visitors get a page when something is wrong: for addresses that lead nowhere, or for other
 * errors. Such a page has no address of its own.
 */
export const selectsErrorPage = (db: Pick<Database, 'select'>): SQL =>
	sql`(${isChosenAs(db, 'notFoundPage')} or ${isChosenAs(db, 'errorPage')})`;

/** A live page, and the address that search engines should list it with. */
export interface PublishedPage extends PageContent {
	/** The path, with the page of its lists if it isn't the first, but not how they are filtered. */
	address: string;
	/** Whether only visitors who are logged in can see it. Whoever sends it has to check that. */
	loginRequired: boolean;
	/** Whether it must not be kept for other visitors. */
	skipCache: boolean;
	/** The item that it shows, as components get it. Not for visitors, as it has all of its fields. */
	item?: { collection: CollectionDefinition; shown: Record<string, unknown> };
}

interface FoundPage {
	id: string;
	page: StoredPage;
	layout?: StoredLayout;
	item?: PageItem;
}

/** What the app's own code can know about a live page. */
export interface AppPage {
	id: string;
	path: string;
	title: string;
	description: string;
	/** Whether search engines can list it, as far as its own settings say. */
	index: boolean;
	/** Whether only visitors who are logged in can see it. */
	loginRequired: boolean;
	/** When it was last published. */
	publishedAt: Date;
	createdAt: Date;
	/** When what visitors see last changed. Saving a draft doesn't change it. */
	updatedAt: Date;
}

const live = {
	id: pages.id,
	path: pages.path,
	title: sql<string>`${pages.published} ->> 'title'`,
	description: sql<string>`coalesce(${pages.published} ->> 'description', '')`,
	index: sql<boolean>`coalesce((${pages.published} ->> 'index')::boolean, true)`,
	loginRequired: sql<boolean>`coalesce((${pages.published} ->> 'loginRequired')::boolean, false)`,
	publishedAt: sql`${pages.publishedAt}`.mapWith(pages.publishedAt),
	createdAt: pages.createdAt,
	updatedAt: sql`${pages.publishedAt}`.mapWith(pages.publishedAt)
};

export function createPageService(
	db: Database,
	config: CmsConfig,
	media: Pick<MediaService, 'getFiles'>
) {
	const isErrorPage = selectsErrorPage(db);

	/** The last one that could be read, for when the database can't be reached. */
	let keptErrorPage: PageContent | undefined;
	let keptAt = 0;

	return {
		/**
		 * The live page at a path, with the content of its layout and shared blocks, and its item if
		 * it shows one. `number` is the page of its lists: there is nothing past their end. `params`
		 * is what the visitor chose for them. The pages for errors aren't found at their own address.
		 */
		async getPublished(
			path: string,
			number = 1,
			params: ListParams = {}
		): Promise<PublishedPage | undefined> {
			const found = await findPage(path, 'published');
			const loaded = found && (await load(found, number, params, 'published', path));
			if (!loaded) return;

			const { content, item, isPaginated } = loaded;
			const isFirst = !isPaginated || number === 1 || Object.keys(params).length > 0;
			return {
				...content,
				loginRequired: found.page.loginRequired ?? false,
				skipCache: found.page.skipCache ?? false,
				address: normalizePath(path) + (isFirst ? '' : `?page=${number}`),
				item
			};
		},

		/**
		 * What `getPublished` would return if every draft on the site were published. Checks no
		 * permissions, and visitors must never get it. The pages for errors are found at their own
		 * address, as editors want to see them too.
		 */
		async getPreview(
			path: string,
			number = 1,
			params: ListParams = {}
		): Promise<PagePreview | undefined> {
			const found = await findPage(path, 'draft');
			const loaded = found && (await load(found, number, params, 'draft', path));
			if (!loaded) return;

			const { id: page, item } = found;
			return {
				content: loaded.content,
				page,
				...(item ? { item: { id: item.id, collection: item.collection.name } } : {})
			};
		},

		/**
		 * The live pages by their path, without those that show the items of a collection and those for
		 * errors. With a `path`, only the page there.
		 */
		async listLive(path?: string): Promise<AppPage[]> {
			return db
				.select(live)
				.from(pages)
				.where(
					and(
						isNotNull(pages.published),
						isNull(pages.collection),
						not(isErrorPage),
						path === undefined ? undefined : eq(pages.path, normalizePath(path))
					)
				)
				.orderBy(asc(pages.path));
		},

		/** Whether visitors find a page of its own at a path, not an item. */
		async isLive(path: string): Promise<boolean> {
			const [page] = await db
				.select({ id: pages.id })
				.from(pages)
				.where(
					and(eq(pages.path, normalizePath(path)), isNotNull(pages.published), not(isErrorPage))
				);
			return !!page;
		},

		/** The live page for addresses that lead nowhere, if there is one. */
		async getNotFound(): Promise<PageContent | undefined> {
			return loadChosen('notFoundPage');
		},

		/**
		 * The live page for other errors, if there is one. If the database can't be reached, it is the
		 * last one that `keepErrorPage` found.
		 */
		async getErrorPage(): Promise<PageContent | undefined> {
			try {
				return await readErrorPage();
			} catch (error) {
				console.error("The CMS couldn't read the error page", error);
				return keptErrorPage;
			}
		},

		/** Remembers the page for errors, once a minute at most. Call it while everything works. */
		async keepErrorPage(): Promise<void> {
			if (Date.now() - keptAt < KEEP_ERROR_PAGE_MS) return;
			keptAt = Date.now();
			// Only a precaution: the page that is asked for says what is wrong.
			await readErrorPage().catch(() => {});
		},

		/** The pages as their drafts describe them, by their path if there is no other order. Searches paths and titles. */
		list({
			search,
			page,
			sort,
			status,
			layout,
			block,
			index,
			singleOnly
		}: ListPagesQuery): Promise<Paginated<PageSummary>> {
			const filter = and(
				contains(search, pages.path, summary.title),
				status && eq(pageStatus, status),
				layout && findLayout(config, layout) ? eq(summary.layout, layout) : undefined,
				block && findBlock(config, block) ? hasBlock(block) : undefined,
				index && eq(summary.index, index === 'yes'),
				singleOnly ? isNull(pages.collection) : undefined
			);
			return paginate(page, db.$count(pages, filter), ({ limit, offset }) =>
				db
					.select(summary)
					.from(pages)
					.where(filter)
					.orderBy(
						...sortBy(sort, {
							path: pages.path,
							title: sql`lower(${summary.title})`,
							status: statusRank(pageStatus),
							created: pages.createdAt,
							updated: pages.updatedAt
						}),
						asc(pages.path)
					)
					.limit(limit)
					.offset(offset)
			);
		},

		/** A page's draft, to edit it. */
		async getDraft(id: string): Promise<PageDraft | undefined> {
			const [row] = await db
				.select({ ...summary, draft: pages.draft, revision: pages.revision })
				.from(pages)
				.where(eq(pages.id, id));
			if (!row) return;

			const { draft, ...page } = row;
			const [sharedBlocks, preview] = await Promise.all([
				getSharedInfo(db, findSharedIds(draft.blocks)),
				findPagePreview(db, config, page)
			]);
			return { ...page, blocks: draft.blocks, sharedBlocks, preview };
		},

		/** Adds an empty draft. */
		async create({
			path,
			title,
			description,
			index,
			loginRequired,
			skipCache,
			image,
			layout,
			collection: name
		}: PageSettings & { collection?: string }): Promise<string> {
			const draft = validatePage(config, {
				title,
				description,
				index,
				loginRequired,
				skipCache,
				image,
				layout,
				blocks: []
			});
			const collection = name || null;
			if (collection) requirePublic(config, collection);
			const values = { path: checkPath(config, path, collection), collection, draft };

			try {
				const [page] = await db
					.insert(pages)
					.values(values)
					.onConflictDoNothing({ target: pages.path })
					.returning({ id: pages.id });

				if (!page) throw pathTaken(values.path);
				return page.id;
			} catch (error) {
				if (isUniqueViolation(error)) throw collectionTaken();
				throw error;
			}
		},

		/**
		 * Adds a draft with the blocks that another page's draft has, mistakes included. A shared
		 * block stays shared. The page of a collection has no copy, as there can only be one.
		 */
		async duplicate(
			id: string,
			{ path, title, description, index, loginRequired, skipCache, image, layout }: PageSettings
		): Promise<string> {
			validatePageSettings(config, { title, layout });

			return db.transaction(async (tx) => {
				const [source] = await tx
					.select({ draft: pages.draft, collection: pages.collection })
					.from(pages)
					.where(eq(pages.id, id));
				if (!source) throw gone();
				if (source.collection) throw collectionTaken();

				const { blocks } = source.draft;
				await holdShared(tx, findSharedIds(blocks));
				const values = {
					path: checkPath(config, path, null),
					draft: { title, description, index, loginRequired, skipCache, image, layout, blocks }
				};
				const [page] = await tx
					.insert(pages)
					.values(values)
					.onConflictDoNothing({ target: pages.path })
					.returning({ id: pages.id });

				if (!page) throw pathTaken(values.path);
				return page.id;
			});
		},

		/**
		 * Everything but the path goes to the draft. A page has one path, so a new one is live at once:
		 * with `onlyDrafts`, that is refused for a live page.
		 */
		async updateSettings(
			id: string,
			{ path, title, description, index, loginRequired, skipCache, image, layout }: PageSettings,
			{ onlyDrafts = false } = {}
		): Promise<void> {
			validatePageSettings(config, { title, layout });
			const [page] = await db
				.select({
					collection: pages.collection,
					path: pages.path,
					isLive: sql<boolean>`${pages.published} is not null`
				})
				.from(pages)
				.where(eq(pages.id, id));
			if (!page) throw gone();
			const newPath = checkPath(config, path, page.collection);
			if (onlyDrafts && page.isLive && newPath !== page.path) {
				throw new PathError("Your role can't change the address of a page that is live");
			}

			try {
				await updatePage(id, {
					path: newPath,
					// Leaves the blocks alone, in case someone is editing them.
					draft: sql`${pages.draft} || ${JSON.stringify({ title, description, index, loginRequired, skipCache, image, layout })}::jsonb`
				});
			} catch (error) {
				if (isUniqueViolation(error)) throw pathTaken(newPath);
				throw error;
			}
		},

		/** What search results show for the drafts, in the order of their paths. */
		async getHeads(ids: string[]): Promise<PageHead[]> {
			const { id, path, title, description, status } = summary;
			return db
				.select({
					id,
					path,
					title,
					description,
					status,
					waits: sql<boolean>`${pages.published} is not null and (
						${pages.published} ->> 'title' is distinct from ${title}
						or coalesce(${pages.published} ->> 'description', '') <> ${description}
					)`
				})
				.from(pages)
				.where(inArray(pages.id, ids))
				.orderBy(asc(pages.path));
		},

		/** Changes that in the draft, and with `live` in what visitors see too, if it is live. */
		async setHead(
			id: string,
			{ title, description }: Pick<PageHead, 'title' | 'description'>,
			live = false
		): Promise<void> {
			const head = sql`${JSON.stringify({ title, description })}::jsonb`;
			await updatePage(id, {
				draft: sql`${pages.draft} || ${head}`,
				...(live
					? {
							// Stays null for a page that isn't live.
							published: sql`${pages.published} || ${head}`,
							publishedAt: sql`case when ${pages.published} is not null then now() end`
						}
					: {})
			});
		},

		/** Whether search engines can list the page, once its draft is published. */
		async setIndex(id: string, index: boolean): Promise<void> {
			await updatePage(id, { draft: sql`${pages.draft} || ${JSON.stringify({ index })}::jsonb` });
		},

		/**
		 * Replaces the blocks of the draft, mistakes included. The live page doesn't change. With a
		 * `revision`, only if no others were saved since.
		 */
		async saveBlocks(
			id: string,
			blocks: PageInput['blocks'],
			revision?: number,
			by?: string
		): Promise<DraftResult<PageBlock[]>> {
			return changeDraft(id, revision, async (draft, tx, collection) => {
				checkItemBlocks(config, blocks, collection);
				const types = await holdShared(tx, findSharedIds(blocks));
				const read = readDraftBlocks(config, blocks, draft.blocks, collection);
				return {
					draft: { ...draft, blocks: stampShared(config, read, types) },
					...revise(by)
				};
			});
		},

		/**
		 * Creates the page at a path, or replaces its draft. The live page doesn't change. With a
		 * `collection`, it shows the collection's items, and its path ends with `/[slug]`.
		 */
		async saveDraft(path: string, input: PageInput & { collection?: string }): Promise<string> {
			const collection = input.collection ?? null;
			if (collection) requirePublic(config, collection);
			const valid = validatePage(config, input, [], collection);
			checkItemBlocks(config, valid.blocks, collection);
			const checkedPath = checkPath(config, path, collection);

			try {
				return await db.transaction(async (tx) => {
					const types = await holdShared(tx, findSharedIds(valid.blocks));
					const draft = { ...valid, blocks: stampShared(config, valid.blocks, types) };

					const [page] = await tx
						.insert(pages)
						.values({ path: checkedPath, collection, draft })
						.onConflictDoUpdate({
							target: pages.path,
							set: { collection, draft, ...revise(), updatedAt: new Date() }
						})
						.returning({ id: pages.id });

					if (!page) throw new Error('Saving the page returned nothing');
					return page.id;
				});
			} catch (error) {
				if (isUniqueViolation(error)) throw collectionTaken();
				throw error;
			}
		},

		/**
		 * Makes the draft live, if nothing in it is wrong, along with its shared blocks that never were.
		 * With a `revision`, only if no other blocks were saved since.
		 */
		async publish(
			id: string,
			revision?: number,
			{ withShared = true } = {}
		): Promise<DraftResult<PageBlock[]>> {
			return changeDraft(id, revision, async (saved, tx, collection) => {
				const draft = validateDraft(config, saved, collection);
				checkItemBlocks(config, draft.blocks, collection);
				const sharedIds = findSharedIds(draft.blocks);
				await publishNewShared(tx, config, sharedIds, withShared);
				// Their settings are the page's.
				const shared = await getSharedContents(tx, sharedIds, 'published');
				const files = findInPage(config, insertShared(draft, shared), undefined, findMediaIds);
				await checkFiles(tx, [...files, draft.image ?? '']);
				return { draft, published: draft, publishedAt: new Date() };
			});
		},

		/**
		 * Makes the draft the same as the live page again, settings included. The path isn't part of
		 * either. With a `revision`, only if no other blocks were saved since.
		 */
		async discardDraft(
			id: string,
			revision?: number,
			by?: string
		): Promise<DraftResult<PageBlock[]>> {
			return changeDraft(id, revision, (draft, _tx, _collection, published) => {
				if (!published) throw notLive();
				return { draft: published, ...(isSame(draft, published) ? {} : revise(by)) };
			});
		},

		/**
		 * Takes the page offline. What was live is gone, but the draft stays. Returns the path where
		 * visitors found it, if they did.
		 */
		async unpublish(id: string): Promise<string | undefined> {
			const path = await getLivePath(id);
			await updatePage(id, { published: null, publishedAt: null });
			return path;
		},

		/** What links to these pages. */
		findUsage: (ids: string[], isVisible?: IsVisible): Promise<Usage> =>
			findUsage(db, config, ids, { isVisible }),

		/** Removes a page for good, live version included. Returns the path where visitors found it, if they did. */
		async delete(id: string): Promise<string | undefined> {
			const [used] = await db
				.select({ id: pages.id })
				.from(pages)
				.where(and(eq(pages.id, id), isErrorPage));
			if (used) {
				throw new ContentError(
					'Visitors get this page when something is wrong. Choose another one in the site settings first'
				);
			}
			const path = await getLivePath(id);
			await db.delete(pages).where(eq(pages.id, id));
			return path;
		}
	};

	async function loadChosen(
		setting: 'notFoundPage' | 'errorPage'
	): Promise<PageContent | undefined> {
		const found = await selectPage(
			and(isChosenAs(db, setting), isNull(pages.collection)),
			'published'
		);
		return found && (await load(found, 1, {}, 'published'))?.content;
	}

	async function readErrorPage(): Promise<PageContent | undefined> {
		keptErrorPage = await loadChosen('errorPage');
		keptAt = Date.now();
		return keptErrorPage;
	}

	/** Where visitors find a page. Those for errors have no address. */
	async function getLivePath(id: string): Promise<string | undefined> {
		const [page] = await db
			.select({ path: pages.path })
			.from(pages)
			.where(and(eq(pages.id, id), isNotNull(pages.published), not(isErrorPage)));
		return page?.path;
	}

	/** Adds everything that a page shows, in the same version. `path` is the one it was opened at. */
	async function load(
		found: FoundPage,
		number: number,
		params: ListParams,
		version: ContentVersion,
		path?: string
	): Promise<
		{ content: PageContent; item: PublishedPage['item']; isPaginated: boolean } | undefined
	> {
		const { layout, item } = found;
		const shared = await getSharedContents(db, findSharedIds(found.page.blocks), version);
		const page = insertShared(found.page, shared);

		const options = await loadOptions(db, findPageOptions(config, page), version);
		const queries = findPageLists(config, page, { item, params, options });
		const lists = await loadLists(db, config, queries, number, version);
		const paginated = [...lists].filter(([id]) => queries.get(id)?.paginated);
		if (
			number > 1 &&
			paginated.length &&
			paginated.every(([, { pageCount }]) => number > pageCount)
		) {
			return;
		}

		const shown: { fields: Fields; data: unknown }[] = [
			...(item ? [{ fields: item.collection.fields, data: item.data }] : []),
			...[...lists].flatMap(([id, { items }]) =>
				items.map(({ data }) => ({ fields: queries.get(id)?.fields ?? {}, data }))
			)
		];
		const related = await loadRelated(
			db,
			config,
			shown.flatMap(({ fields, data }) => findReferences(fields, data)),
			version
		);
		for (const { collection, data } of related.values()) {
			shown.push({ fields: findCollection(config, collection)?.fields ?? {}, data });
		}

		const findAll = (find: FindInFields) => [
			...new Set([
				...findInPage(config, page, layout, find),
				...shown.flatMap(({ fields, data }) => find(fields, data))
			])
		];
		const [files, links] = await Promise.all([
			media.getFiles([...findAll(findMediaIds), ...(page.image ? [page.image] : [])]),
			getLinkPaths(db, config, findAll(findTargetLinks), version)
		]);
		const content = readPage(config, page, layout, files, {
			lists,
			related,
			links,
			item,
			params,
			options
		});
		const breadcrumbs =
			path === undefined
				? []
				: await findBreadcrumbs(
						db,
						config,
						{ path: normalizePath(path), title: content.title },
						version
					);
		return {
			content: { ...content, breadcrumbs },
			item: item && {
				collection: item.collection,
				shown: showItem(item.collection.fields, item, files, { related, links })
			},
			isPaginated: paginated.length > 0
		};
	}

	/** A page of its own goes before the one for all items of a collection. */
	async function findPage(path: string, version: ContentVersion): Promise<FoundPage | undefined> {
		const normalized = normalizePath(path);
		const own = await selectPage(
			and(
				eq(pages.path, normalized),
				isNull(pages.collection),
				version === 'published' ? not(isErrorPage) : undefined
			),
			version
		);
		if (own) return own;

		const match = (await matchItems(db, config, [normalized], version)).find(
			(match) => match.path === normalized
		);
		if (!match) return;

		const { collection, item } = match;
		const found = await selectPage(eq(pages.collection, collection.name), version);
		return found && { ...found, item: { ...toLiveItem(item, normalized), collection } };
	}

	async function selectPage(filter: SQL | undefined, version: ContentVersion) {
		const [row] = await db
			.select({
				id: pages.id,
				page: pages[version],
				layout: layouts[version]
			})
			.from(pages)
			.leftJoin(layouts, eq(layouts.name, sql`${pages[version]} ->> 'layout'`))
			.where(filter);
		return row?.page ? { id: row.id, page: row.page, layout: row.layout ?? undefined } : undefined;
	}

	async function changeDraft(
		id: string,
		revision: number | undefined,
		change: (
			draft: StoredPage,
			tx: Pick<Database, 'select' | 'update'>,
			collection: string | null,
			published: StoredPage | null
		) => PageChanges | Promise<PageChanges>
	): Promise<DraftResult<PageBlock[]>> {
		return db.transaction(async (tx) => {
			// Locked, so that settings saved at the same time aren't overwritten.
			const [page] = await tx
				.select({
					draft: pages.draft,
					published: pages.published,
					collection: pages.collection,
					revision: pages.revision
				})
				.from(pages)
				.where(eq(pages.id, id))
				.for('update');
			if (!page) throw gone();
			if (revision !== undefined && revision !== page.revision) {
				return { newer: { revision: page.revision, content: page.draft.blocks } };
			}

			const [changed] = await tx
				.update(pages)
				.set(await change(page.draft, tx, page.collection, page.published))
				.where(eq(pages.id, id))
				.returning({ revision: pages.revision });
			if (!changed) throw gone();
			return changed;
		});
	}

	async function updatePage(
		id: string,
		values: { path?: string; draft?: SQL; published?: SQL | null; publishedAt?: SQL | null }
	): Promise<void> {
		const updated = await db
			.update(pages)
			.set(values)
			.where(eq(pages.id, id))
			.returning({ id: pages.id });

		if (!updated.length) throw gone();
	}
}

function checkPath(config: CmsConfig, path: string, collection: string | null): string {
	const problem = findTemplatePathProblem(path);
	if (problem) throw new ContentError(`"${path}" can't be used as a path. ${problem}`);

	const normalized = normalizePath(path);
	if (collection && !isTemplatePath(normalized)) {
		throw new PathError('End the path with /[slug], which stands for the slug of each item');
	}
	if (!collection && isTemplatePath(normalized)) {
		throw new PathError(
			'Only a page that shows the items of a collection can have [slug] in its path'
		);
	}
	const definition = collection && findCollection(config, collection);
	const relationProblem = definition && findPathRelationProblem(normalized, definition);
	if (relationProblem) throw new PathError(relationProblem);
	return normalized;
}

function requirePublic(config: CmsConfig, collection: string): void {
	if (!findPublicCollection(config, collection)) {
		throw new ContentError(`No page can show the items of "${collection}"`);
	}
}

function collectionTaken(): ContentError {
	return new ContentError('This collection already has a page for its items');
}

function gone(): ContentError {
	return new ContentError('This page no longer exists');
}

function pathTaken(path: string): PathError {
	return new PathError(`There is already a page at "${path}"`);
}
