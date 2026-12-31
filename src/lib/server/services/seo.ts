import { and, inArray, isNotNull, sql } from 'drizzle-orm';
import { findBlock, findLayout, getPublicCollections, type CmsConfig } from '../../core/config.js';
import { findInPage, findPageLists, findSharedIds, insertShared } from '../../core/content.js';
import {
	findLinksIn,
	findMediaIds,
	summarize,
	type Fields,
	type FindInFields
} from '../../core/fields.js';
import { readLinkTarget, toLink } from '../../core/links.js';
import { findHeadingProblems } from '../../core/headings.js';
import { NO_FOCUS, type SearchFocus } from '../../core/search-focus.js';
import type { ContestedPhrase, FromGoogle } from '../../core/search-performance.js';
import { checkText } from '../../core/text/check.js';
import { describeFinding } from '../../core/text/findings.js';
import { findLanguage } from '../../core/text/language.js';
import { describeMissing, getPhraseKey } from '../../core/text/phrases.js';
import { isPattern, matchPattern } from '../../core/redirect-paths.js';
import { isReservedPath, normalizePath } from '../../core/paths.js';
import { parseTarget, type RedirectType } from '../../core/redirects.js';
import { findReferences } from '../../core/relations.js';
import {
	DESCRIPTION_LENGTH,
	isOpenedProblem,
	isSlowProblem,
	MAX_OPENED_PAGES,
	nameSome,
	SEO_PROBLEMS,
	TITLE_LENGTH,
	type OpenedProblemKind,
	type SeoProblem,
	type SeoProblemKind,
	type SeoQuery,
	type SeoReport,
	type SeoResult
} from '../../core/seo.js';
import type { Database } from '../db/index.js';
import { items, layouts, pages, redirects as redirectsTable, sharedBlocks } from '../db/schema.js';
import { paginate } from '../pagination.js';
import { findItemPages } from './item-pages.js';
import { getTemplates } from './item-paths.js';
import { getLinkPaths, getLinkTargets } from './links.js';
import type { MediaService } from './media.js';
import { selectsNotFoundPage } from './pages.js';
import type { RedirectService } from './redirects.js';

export type SeoService = ReturnType<typeof createSeoService>;

/** What only the running app knows. */
export interface SeoSite {
	/** Whether the app has a route of its own at a path, which the CMS doesn't know. */
	isAppPath: (path: string) => Promise<boolean>;
	/** Opens a page like a visitor. */
	open: (path: string) => Promise<OpenedPage>;
	/** The phrases that Google shows several pages for. Undefined if it isn't connected. */
	findContested: () => Promise<FromGoogle<ContestedPhrase[]> | undefined>;
}

export interface OpenedPage {
	status: number;
	/** Empty if it isn't a page. */
	html: string;
}

/** How many pages are opened at the same time. */
const OPENED_AT_ONCE = 4;

/** How many of the phrases from Google are named for each page. */
const MAX_CONTESTED = 5;

/** More redirects than this, one after the other, never lead anywhere: browsers give up as well. */
const MAX_REDIRECTS = 20;

/** Where visitors of a path end up. */
interface Destination {
	/** The page or item there. Undefined for what isn't checked, like a route of the app. */
	path?: string;
	/** The path that nothing answers, if it leads nowhere. */
	lost?: string;
	/** Of the redirects on the way. */
	types: RedirectType[];
}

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
	/** What it should be found for. */
	focus?: SearchFocus;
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
	media: Pick<MediaService, 'getFiles' | 'findWithoutAlt'>,
	redirects: Pick<RedirectService, 'resolve'>,
	origin: string
) {
	return {
		/** Looks for problems in everything that is live. Those that take long only if they are asked for. */
		async check({ page, problem }: SeoQuery, site: SeoSite): Promise<SeoReport> {
			const { results, unopened, googleProblem } = await findProblems(site, problem);
			const has = ({ problems }: SeoResult, kind: SeoProblemKind) =>
				problems.some((problem) => problem.kind === kind);
			const counts = Object.fromEntries(
				Object.keys(SEO_PROBLEMS)
					.map((kind) => kind as SeoProblemKind)
					.filter((kind) => kind === problem || !isSlowProblem(kind))
					.map((kind) => [kind, results.filter((result) => has(result, kind)).length])
			) as SeoReport['counts'];

			const found = problem ? results.filter((result) => has(result, problem)) : results;
			const list = await paginate(page, Promise.resolve(found.length), ({ limit, offset }) =>
				Promise.resolve(found.slice(offset, offset + limit))
			);
			return { ...list, counts, unopened, googleProblem };
		}
	};

	async function findProblems(
		site: SeoSite,
		asked: SeoProblemKind | undefined
	): Promise<{ results: SeoResult[]; unopened: number; googleProblem?: string }> {
		const sources = await findSources();
		const follow = createFollower(sources, site);
		const [findAltProblem, links, redirectResults, texts, overlap] = await Promise.all([
			checkImages(sources),
			checkLinks(sources, follow),
			checkRedirects(sources, follow, site),
			checkTexts(sources, isOpenedProblem(asked) ? asked : undefined, site),
			checkOverlap(sources, asked === 'overlap' ? site : undefined)
		]);
		const searched = sources.filter(isSearched);
		const byTitle = groupPaths(searched, ({ head }) => head.title);
		const byDescription = groupPaths(searched, ({ head }) => head.description);

		const results = sources
			.map((source): SeoResult => {
				const { result, hidden } = source;
				// Nobody finds what is hidden in search results, and often it isn't linked on purpose.
				return {
					...result,
					problems: [
						...(isSearched(source) ? checkHead(source, byTitle, byDescription) : []),
						...links.findProblems(source),
						...texts.findProblems(source),
						...overlap.findProblems(source),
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
			.concat(redirectResults)
			.filter(({ problems }) => problems.length)
			.sort(
				(a, b) => Number(isOnlyHidden(a)) - Number(isOnlyHidden(b)) || compare(a.label, b.label)
			);
		return { results, unopened: texts.unopened, googleProblem: overlap.googleProblem };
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
					focus: pages.focus,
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

		const own = rows.map(({ id, path, collection, page, focus, isNotFoundPage }): Source => {
			const { title, description = '', index = true, loginRequired = false } = page;
			// What is in shared blocks and layouts is reported once, for themselves.
			const content = insertShared(page, new Map());
			return {
				result: { type: 'page', id, label: path, title },
				images: findInPage(config, content, undefined, findMediaIds),
				links: findInPage(config, content, undefined, findLinksIn),
				...(collection || isNotFoundPage ? {} : { path, head: { title, description } }),
				focus: focus ?? undefined,
				...((index && !loginRequired) || isNotFoundPage
					? {}
					: { hidden: sayHidden(!!collection, loginRequired) })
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
		const focuses = new Map(
			(
				await db
					.select({ id: items.id, focus: items.focus })
					.from(items)
					.where(and(isNotNull(items.published), isNotNull(items.focus)))
			).map(({ id, focus }) => [id, focus ?? undefined])
		);

		for (const collection of getPublicCollections(config)) {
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
					focus: focuses.get(id),
					...(hasPage && template?.index !== false && !template?.loginRequired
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
		const lacking = await media.findWithoutAlt([
			...new Set(sources.flatMap(({ images }) => images))
		]);
		return ({ images }) => {
			const names = [...new Set(images)].flatMap((id) => lacking.get(id) ?? []);
			return names.length
				? [{ kind: 'alt', text: `Images without alt text: ${nameSome(names)}` }]
				: [];
		};
	}

	/** Finds out where paths lead, through redirects. */
	function createFollower(sources: Source[], { isAppPath }: SeoSite) {
		const known = new Set(sources.flatMap(({ path }) => path ?? []));

		return async (start: string): Promise<Destination> => {
			const types: RedirectType[] = [];
			let path = start;
			while (types.length <= MAX_REDIRECTS) {
				if (known.has(path)) return { path, types };
				if (await isAppPath(path)) return { types };
				const redirect = await redirects.resolve(path);
				if (!redirect || redirect.type === 'gone') break;
				types.push(redirect.type);
				const next = toOwnPath(redirect.href);
				if (next === undefined) return { types };
				path = next;
			}
			return { lost: path, types };
		};
	}

	/** Looks for redirects that lead nowhere, or to another one. */
	async function checkRedirects(
		sources: Source[],
		follow: (path: string) => Promise<Destination>,
		{ isAppPath }: SeoSite
	): Promise<SeoResult[]> {
		const [rows, templates] = await Promise.all([
			db
				.select({
					id: redirectsTable.id,
					from: redirectsTable.from,
					to: redirectsTable.to,
					permanent: redirectsTable.permanent
				})
				.from(redirectsTable),
			getTemplates(db)
		]);
		const paths = sources.flatMap(({ path }) => path ?? []);

		/** Like `follow`, for a target like `/news/[slug]` or `/news/*`, which stands for many paths. */
		const followPattern = async (path: string): Promise<Destination> => {
			const isFound =
				[...templates.values()].includes(path) ||
				[...templates.values(), ...paths].some((other) => matchPattern(other, path)) ||
				(await isAppPath(path));
			if (isFound) return { types: [] };
			const next = rows.find(({ from }) => from === path);
			// It is checked as well, so there is no need to follow it to the end.
			return next && next.to !== null
				? { types: [next.permanent ? 'permanent' : 'temporary'] }
				: { lost: path, types: [] };
		};

		const findProblem = async (to: string | null): Promise<string | undefined> => {
			// What is gone leads nowhere on purpose.
			const path = to === null ? undefined : toOwnPath(to);
			if (path === undefined) return;
			const { path: end, lost, types } = await (isPattern(path) ? followPattern : follow)(path);
			if (lost !== undefined) return `Leads nowhere: ${lost}`;
			// One that is temporary may end, so it is right to go through it.
			if (types[0] === 'permanent') {
				return `Leads to another redirect${end === undefined ? '' : `. Send it straight to ${end}`}`;
			}
		};

		return Promise.all(
			rows.map(async ({ id, from, to }): Promise<SeoResult> => {
				const text = await findProblem(to);
				return {
					type: 'redirect',
					id,
					label: from,
					title: to === null ? 'Gone for good' : `Redirect to ${to}`,
					problems: text ? [{ kind: 'redirects', text }] : []
				};
			})
		);
	}

	/** Opens the pages that search engines can list, as their texts come from the app's components. */
	async function checkTexts(
		sources: Source[],
		kind: OpenedProblemKind | undefined,
		{ open }: SeoSite
	) {
		const language = findLanguage(config.locale);
		const isChecked = kind === 'headings' || (kind && language);
		// Those that fail are reported anyway.
		const wanted = (isChecked ? sources : [])
			.filter(isSearched)
			.filter(({ failed, focus }) => !failed && (kind !== 'phrases' || focus));
		const queue = wanted.slice(0, MAX_OPENED_PAGES);
		const problems = new Map<Source, string[]>();
		let unopened = wanted.length - queue.length;

		const check = ({ path, head, focus = NO_FOCUS }: Searched, html: string): string[] => {
			if (kind === 'headings') return findHeadingProblems(html);
			if (!language) return [];
			const text = checkText(html, { ...head, path }, focus, language);
			if (kind === 'readability') return text.readability.map(describeFinding);
			const missing = describeMissing(focus.phrase, text.placements);
			return [...(missing ? [missing] : []), ...text.phrases.map(describeFinding)];
		};
		const work = async () => {
			for (let source = queue.shift(); source; source = queue.shift()) {
				const { status, html } = await open(source.path);
				// During maintenance, every page only has a message.
				if (status === 503) unopened++;
				else if (status >= 400) problems.set(source, [`The page doesn't open: error ${status}`]);
				else if (html) problems.set(source, check(source, html));
			}
		};
		await Promise.all(Array.from({ length: OPENED_AT_ONCE }, work));

		return {
			unopened,
			findProblems: (source: Source): SeoProblem[] =>
				kind ? (problems.get(source) ?? []).map((text) => ({ kind, text })) : []
		};
	}

	/** Looks for pages that compete for the same phrase: those that editors chose, and what Google says. */
	async function checkOverlap(sources: Source[], site: SeoSite | undefined) {
		const contested = await site?.findContested();
		const language = findLanguage(config.locale);
		const toPhraseKey = (phrase: string) => getPhraseKey(phrase, language);
		const searched = sources.filter(isSearched);
		/** The paths that have each phrase as their main one. */
		const byPhrase = new Map<string, string[]>();
		for (const { path, focus } of searched) {
			const key = toPhraseKey(focus?.phrase ?? '');
			if (key) byPhrase.set(key, [...(byPhrase.get(key) ?? []), path]);
		}
		const shown = new Map<string, ContestedPhrase[]>();
		for (const phrase of contested?.data ?? []) {
			for (const path of phrase.paths) shown.set(path, [...(shown.get(path) ?? []), phrase]);
		}

		const findProblems = (source: Source): SeoProblem[] => {
			if (!isSearched(source)) return [];
			const { path, focus = NO_FOCUS } = source;
			const findOthers = (phrase: string) =>
				(byPhrase.get(toPhraseKey(phrase)) ?? []).filter((other) => other !== path);
			const same = findOthers(focus.phrase);
			const texts = [
				...(same.length ? [`Same main phrase as ${nameSome(same)}: “${focus.phrase}”`] : []),
				...focus.more.flatMap((phrase) => {
					const others = findOthers(phrase);
					return others.length ? [`“${phrase}” is the main phrase of ${nameSome(others)}`] : [];
				}),
				...(shown.get(normalizePath(path)) ?? [])
					.slice(0, MAX_CONTESTED)
					.map(
						({ phrase, paths }) =>
							`For “${phrase}”, Google also shows ${nameSome(paths.filter((other) => other !== path))}`
					)
			];
			return texts.map((text) => ({ kind: 'overlap', text }));
		};
		return { findProblems, googleProblem: contested?.problem };
	}

	/** Follows every link on the site. Those to other sites aren't checked. */
	async function checkLinks(sources: Source[], followPath: (path: string) => Promise<Destination>) {
		const all = [...new Set(sources.flatMap(({ links }) => links))];
		const chosen = [...new Set(all.flatMap((link) => toChosen(link) ?? []))];
		const livePaths = await getLinkPaths(db, config, chosen, 'published');
		const targets = await getLinkTargets(
			db,
			config,
			chosen.filter((link) => !livePaths.has(link))
		);

		/** Where a link leads on this site, and what to call it if that isn't right. */
		interface Followed {
			path?: string;
			broken?: string;
			/** Only if the redirect is permanent. With a temporary one, the old address stays right. */
			redirected?: string;
		}
		const followed = new Map<string, Followed>();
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
			findProblems({ links }: Source): SeoProblem[] {
				const name = (key: 'broken' | 'redirected') => [
					...new Set(links.flatMap((link) => followed.get(link)?.[key] ?? []))
				];
				const broken = name('broken');
				const redirected = name('redirected');
				return [
					...(broken.length
						? [{ kind: 'links' as const, text: `Links that lead nowhere: ${nameSome(broken)}` }]
						: []),
					...(redirected.length
						? [
								{
									kind: 'redirects' as const,
									text: `Links to addresses that moved: ${nameSome(redirected)}`
								}
							]
						: [])
				];
			}
		};

		async function follow(link: string): Promise<Followed> {
			const target = toChosen(link);
			if (target) {
				const path = livePaths.get(target);
				if (path !== undefined) return { path };
				const title = targets.get(target)?.title;
				return { broken: title === undefined ? 'one that was deleted' : `“${title}” (not live)` };
			}

			const path = toOwnPath(link);
			if (path === undefined) return {};
			const { path: end, lost, types } = await followPath(path);
			if (lost !== undefined) return { broken: path };
			return {
				path: end,
				redirected: types[0] === 'permanent' ? `${path}${end ? ` (now ${end})` : ''}` : undefined
			};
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
/** Why search engines can't list a page. */
function sayHidden(isTemplate: boolean, loginRequired: boolean): string {
	if (loginRequired) return 'Only for visitors who are logged in';
	return isTemplate ? 'All of its items are hidden' : 'Hidden in its settings';
}

const isOnlyHidden = ({ problems }: SeoResult) => problems.every(({ kind }) => kind === 'hidden');

const compare = (a: string, b: string) => a.localeCompare(b, 'en');
