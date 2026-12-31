import { inArray, isNotNull, sql } from 'drizzle-orm';
import { findBlock, findLayout, type CmsConfig } from '../../core/config.js';
import { findInPage, findPageLists, findSharedIds, insertShared } from '../../core/content.js';
import {
	findLinksIn,
	findMediaIds,
	summarize,
	type Fields,
	type FindInFields
} from '../../core/fields.js';
import { readLinkTarget, toLink } from '../../core/links.js';
import { isReservedPath } from '../../core/paths.js';
import { parseTarget } from '../../core/redirects.js';
import { findReferences } from '../../core/relations.js';
import {
	DESCRIPTION_LENGTH,
	nameSome,
	SEO_PROBLEMS,
	TITLE_LENGTH,
	type SeoProblem,
	type SeoProblemKind,
	type SeoQuery,
	type SeoReport,
	type SeoResult
} from '../../core/seo.js';
import type { Database } from '../db/index.js';
import { layouts, pages, sharedBlocks } from '../db/schema.js';
import { paginate } from '../pagination.js';
import { findItemPages } from './item-pages.js';
import { getTemplates } from './item-paths.js';
import { getLinkPaths, getLinkTargets } from './links.js';
import type { MediaService } from './media.js';
import { selectsNotFoundPage } from './pages.js';
import type { RedirectService } from './redirects.js';

export type SeoService = ReturnType<typeof createSeoService>;

/** Something live that is checked. */
interface Source {
	result: Omit<SeoResult, 'problems'>;
	/** The ids of its images. */
	images: string[];
	/** As they are saved. */
	links: string[];
	/** Where visitors find it. */
	path?: string;
	/** What search results show. */
	head?: { title: string; description: string };
	/** What is hidden from search engines. */
	hidden?: string;
	/** Whether something else than a link leads to it, such as a list. */
	isListed?: boolean;
	/** Whether the app's code for its page fails. */
	failed?: boolean;
}

/** A source that search engines can list. */
type Searched = Source & Required<Pick<Source, 'path' | 'head'>>;

const isSearched = (source: Source): source is Searched =>
	source.path !== undefined && !!source.head && !source.hidden;

export function createSeoService(
	db: Database,
	config: CmsConfig,
	media: Pick<MediaService, 'getFiles'>,
	redirects: Pick<RedirectService, 'resolve'>,
	origin: string
) {
	return {
		/**
		 * Looks for problems in everything that is live. `isAppPath` says if the app has a route of its
		 * own at a path, which the CMS doesn't know.
		 */
		async check(
			{ page, problem }: SeoQuery,
			isAppPath: (path: string) => Promise<boolean>
		): Promise<SeoReport> {
			const results = await findProblems(isAppPath);
			const has = ({ problems }: SeoResult, kind: SeoProblemKind) =>
				problems.some((problem) => problem.kind === kind);
			const counts = Object.fromEntries(
				Object.keys(SEO_PROBLEMS).map((kind) => [
					kind,
					results.filter((result) => has(result, kind as SeoProblemKind)).length
				])
			) as SeoReport['counts'];

			const found = problem ? results.filter((result) => has(result, problem)) : results;
			const list = await paginate(page, Promise.resolve(found.length), ({ limit, offset }) =>
				Promise.resolve(found.slice(offset, offset + limit))
			);
			return { ...list, counts };
		}
	};

	async function findProblems(isAppPath: (path: string) => Promise<boolean>): Promise<SeoResult[]> {
		const sources = await findSources();
		const [findAltProblem, links] = await Promise.all([
			checkImages(sources),
			checkLinks(sources, isAppPath)
		]);
		const searched = sources.filter(isSearched);
		const byTitle = groupPaths(searched, ({ head }) => head.title);
		const byDescription = groupPaths(searched, ({ head }) => head.description);

		return sources
			.map((source): SeoResult => {
				const { result, hidden } = source;
				// Nobody finds what is hidden in search results, and often it isn't linked on purpose.
				return {
					...result,
					problems: [
						...(isSearched(source) ? checkHead(source, byTitle, byDescription) : []),
						...links.findProblem(source),
						...findAltProblem(source),
						...(isSearched(source) &&
						source.path !== '/' &&
						!source.isListed &&
						!links.isLinked(source.path)
							? [{ kind: 'unlinked' as const, text: 'Nothing on the site links to it' }]
							: []),
						...(hidden ? [{ kind: 'hidden' as const, text: hidden }] : [])
					]
				};
			})
			.filter(({ problems }) => problems.length)
			.sort(
				(a, b) => Number(isOnlyHidden(a)) - Number(isOnlyHidden(b)) || compare(a.label, b.label)
			);
	}

	/** Everything that is live, and what is in it. */
	async function findSources(): Promise<Source[]> {
		const [rows, templates] = await Promise.all([
			db
				.select({
					id: pages.id,
					path: pages.path,
					collection: pages.collection,
					page: sql`${pages.published}`.mapWith(pages.draft),
					isNotFoundPage: sql<boolean>`${selectsNotFoundPage(db)}`
				})
				.from(pages)
				.where(isNotNull(pages.published)),
			getTemplates(db)
		]);
		const sharedIds = [...new Set(rows.flatMap(({ page }) => findSharedIds(page.blocks)))];
		const layoutNames = [...new Set(rows.map(({ page }) => page.layout))];
		const [sharedRows, layoutRows] = await Promise.all([
			sharedIds.length
				? db
						.select({
							id: sharedBlocks.id,
							name: sharedBlocks.name,
							content: sharedBlocks.published
						})
						.from(sharedBlocks)
						.where(inArray(sharedBlocks.id, sharedIds))
				: [],
			layoutNames.length
				? db
						.select({ name: layouts.name, content: layouts.published })
						.from(layouts)
						.where(inArray(layouts.name, layoutNames))
				: []
		]);
		const shared = new Map(
			sharedRows.flatMap(({ id, content }) => (content ? [[id, content] as const] : []))
		);

		const own = rows.map(({ id, path, collection, page, isNotFoundPage }): Source => {
			const { title, description = '', index = true } = page;
			// What is in shared blocks and layouts is reported once, for themselves.
			const content = insertShared(page, new Map());
			return {
				result: { type: 'page', id, label: path, title },
				images: findInPage(config, content, undefined, findMediaIds),
				links: findInPage(config, content, undefined, findLinksIn),
				...(collection || isNotFoundPage ? {} : { path, head: { title, description } }),
				...(index || isNotFoundPage
					? {}
					: { hidden: collection ? 'All of its items are hidden' : 'Hidden in its settings' })
			};
		});
		const parts = [
			...layoutRows.flatMap(({ name, content }): Source[] => {
				const definition = content && findLayout(config, name)?.definition;
				if (!definition) return [];
				const { label, fields } = definition;
				return [
					{
						result: { type: 'layout', id: name, label, title: 'Layout' },
						...findContent(fields, content.data)
					}
				];
			}),
			...sharedRows.flatMap(({ id, name, content }): Source[] => {
				const definition = content && findBlock(config, content.type)?.definition;
				if (!definition) return [];
				return [
					{
						result: { type: 'shared-block', id, label: name, title: 'Shared block' },
						...findContent(definition.fields, content.data)
					}
				];
			})
		];

		/** The collections that a page shows a list of. */
		const listed = new Set(
			rows.flatMap(({ page }) =>
				[...findPageLists(config, insertShared(page, shared)).values()].map(
					({ collection }) => collection.name
				)
			)
		);
		// A page goes before an item at the same path.
		const taken = new Set(rows.map(({ path }) => path));
		const found: Source[] = [];
		/** The items that others point to, as these often show them with a link. */
		const related = new Set<string>();

		for (const collection of config.collections ?? []) {
			const { name, fields } = collection;
			const template = rows.find((row) => row.collection === name)?.page;
			for await (const { item, head, failed } of findItemPages(
				db,
				config,
				media,
				collection,
				templates
			)) {
				const { id, slug, url, data } = item;
				for (const reference of findReferences(fields, data)) related.add(reference.id);
				const summary = summarize(fields, data);
				const title = head?.title || summary || template?.title || slug;
				const hasPage = url !== undefined && !taken.has(url);
				found.push({
					result: { type: 'item', id, collection: name, label: url ?? summary ?? slug, title },
					...findContent(fields, data),
					path: hasPage ? url : undefined,
					failed: hasPage && failed,
					...(hasPage && template?.index !== false
						? {
								head: {
									title,
									description: head?.description || template?.description || ''
								}
							}
						: {}),
					...(hasPage && head?.index === false ? { hidden: 'Hidden in its own fields' } : {}),
					isListed: listed.has(name)
				});
			}
		}
		for (const source of found) source.isListed ||= related.has(source.result.id);

		return [...own, ...parts, ...found];
	}

	async function checkImages(sources: Source[]): Promise<(source: Source) => SeoProblem[]> {
		const files = await media.getFiles([...new Set(sources.flatMap(({ images }) => images))]);
		return ({ images }) => {
			const names = [...new Set(images)].flatMap((id) => {
				const file = files.get(id);
				return file?.image && !file.image.alt.trim() ? [file.name] : [];
			});
			return names.length
				? [{ kind: 'alt', text: `Images without alt text: ${nameSome(names)}` }]
				: [];
		};
	}

	/** Follows every link on the site. Those to other sites aren't checked. */
	async function checkLinks(sources: Source[], isAppPath: (path: string) => Promise<boolean>) {
		const all = [...new Set(sources.flatMap(({ links }) => links))];
		const chosen = [...new Set(all.flatMap((link) => toChosen(link) ?? []))];
		const livePaths = await getLinkPaths(db, config, chosen, 'published');
		const targets = await getLinkTargets(
			db,
			config,
			chosen.filter((link) => !livePaths.has(link))
		);
		const known = new Set(sources.flatMap(({ path }) => path ?? []));

		/** Where a link leads on this site, and what to call it if that is nowhere. */
		const followed = new Map<string, { path?: string; broken?: string }>();
		for (const link of all) followed.set(link, await follow(link));

		/** The paths that something else links to. */
		const linked = new Set(
			sources.flatMap(({ links, path: own }) =>
				links.flatMap((link) => {
					const path = followed.get(link)?.path;
					return path === undefined || path === own ? [] : [path];
				})
			)
		);

		return {
			isLinked: (path: string) => linked.has(path),
			findProblem({ links }: Source): SeoProblem[] {
				const broken = [...new Set(links.flatMap((link) => followed.get(link)?.broken ?? []))];
				return broken.length
					? [{ kind: 'links', text: `Links that lead nowhere: ${nameSome(broken)}` }]
					: [];
			}
		};

		async function follow(link: string): Promise<{ path?: string; broken?: string }> {
			const target = toChosen(link);
			if (target) {
				const path = livePaths.get(target);
				if (path !== undefined) return { path };
				const title = targets.get(target)?.title;
				return { broken: title === undefined ? 'one that was deleted' : `“${title}” (not live)` };
			}

			const path = toOwnPath(link);
			if (path === undefined) return {};
			if (known.has(path)) return { path };
			const redirect = await redirects.resolve(path);
			if (redirect) return { path: toOwnPath(redirect.href) };
			return (await isAppPath(path)) ? {} : { broken: path };
		}
	}

	/** The path of a typed link, if it should lead to a page of this site. */
	function toOwnPath(link: string): string | undefined {
		if (!/^(\/|https?:\/\/)/i.test(link) || !URL.canParse(link, origin)) return;
		const url = new URL(link, origin);
		if (url.origin !== new URL(origin).origin) return;
		const path = parseTarget(url.pathname)?.path;
		// Something with an extension is a file of the app.
		return path === undefined || isReservedPath(path) || /\.\w+$/.test(path) ? undefined : path;
	}
}

const findContent = (fields: Fields, data: unknown) => {
	const find = (search: FindInFields) => search(fields, data);
	return { images: find(findMediaIds), links: find(findLinksIn) };
};

/** A link to a page or item without its suffix. Undefined if it was typed. */
function toChosen(link: string): string | undefined {
	const target = readLinkTarget(link);
	return target && toLink({ kind: target.kind, id: target.id });
}

function checkHead(
	{ path, head: { title, description }, failed }: Searched,
	byTitle: ReadonlyMap<string, string[]>,
	byDescription: ReadonlyMap<string, string[]>
): SeoProblem[] {
	const problems: SeoProblem[] = [];
	const report = (kind: SeoProblemKind, text: string) => problems.push({ kind, text });
	const findOthers = (paths: ReadonlyMap<string, string[]>, text: string) =>
		(paths.get(toKey(text)) ?? []).filter((other) => other !== path);

	if (failed) report('title', "The site's code for this page fails, so it can't be opened");
	if (title.length > TITLE_LENGTH) {
		report('title', `Title may be cut off: ${title.length} characters`);
	}
	const sameTitle = findOthers(byTitle, title);
	if (sameTitle.length) report('title', `Same title as ${nameSome(sameTitle)}`);

	if (!description) report('description', 'No description');
	else {
		if (description.length > DESCRIPTION_LENGTH) {
			report('description', `Description may be cut off: ${description.length} characters`);
		}
		const same = findOthers(byDescription, description);
		if (same.length) report('description', `Same description as ${nameSome(same)}`);
	}
	return problems;
}

const toKey = (text: string) => text.trim().toLowerCase();

/** The paths that have the same text. */
function groupPaths(
	sources: Searched[],
	pick: (source: Searched) => string
): Map<string, string[]> {
	const groups = new Map<string, string[]>();
	for (const source of sources) {
		const key = toKey(pick(source));
		const group = groups.get(key);
		if (group) group.push(source.path);
		else groups.set(key, [source.path]);
	}
	return groups;
}

/** That is often on purpose, so these go last. */
const isOnlyHidden = ({ problems }: SeoResult) => problems.every(({ kind }) => kind === 'hidden');

const compare = (a: string, b: string) => a.localeCompare(b, 'en');
