import { inArray, isNotNull, sql } from 'drizzle-orm';
import { m } from '../../paraglide/messages.js';
import { getLabel } from '../../core/labels.js';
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
import { findHeadingProblems, findHeadings, type PageHeadings } from '../../core/headings.js';
import { NO_FOCUS, type SearchFocus } from '../../core/search-focus.js';
import type { ContestedPhrase, FromGoogle } from '../../core/search-performance.js';
import { checkText } from '../../core/text/check.js';
import { describeFinding } from '../../core/text/findings.js';
import { findLanguage } from '../../core/text/language.js';
import { readPageText, type PageText } from '../../core/text/page-text.js';
import { describeMissing, getPhraseKey } from '../../core/text/phrases.js';
import { isPattern, matchPattern } from '../../core/redirect-paths.js';
import { isReservedPath, normalizePath } from '../../core/paths.js';
import { parseTarget, type RedirectType } from '../../core/redirects.js';
import { findReferences } from '../../core/relations.js';
import {
	DESCRIPTION_LENGTH,
	MAX_OPENED_PAGES,
	nameOthers,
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
import {
	items,
	layouts,
	media as mediaTable,
	pages,
	redirects as redirectsTable,
	sharedBlocks,
	siteSettings
} from '../db/schema.js';
import { paginate } from '../pagination.js';
import { findItemPages } from './item-pages.js';
import { getTemplates } from './item-paths.js';
import { getLinkPaths, getLinkTargets } from './links.js';
import type { MediaService } from './media.js';
import { selectsErrorPage } from './pages.js';
import type { RedirectService } from './redirects.js';
import type { ContentVersion } from './version.js';

export type SeoService = ReturnType<typeof createSeoService>;

/** What only the running app knows. */
export interface SeoSite {
	/** Whether the app has a route of its own at a path, which the CMS doesn't know. */
	isAppPath: (path: string) => Promise<boolean>;
	/** Opens a page like a visitor, or its preview when drafts are checked. */
	open: (path: string) => Promise<OpenedPage>;
	/** Whether Google can be asked. It knows nothing about drafts. */
	isConnected: () => Promise<boolean>;
	/** The phrases that Google shows several pages for. */
	findContested: () => Promise<FromGoogle<ContestedPhrase[]>>;
}

export interface OpenedPage {
	status: number;
	/** Empty if it isn't a page. */
	html: string;
}

/** How many pages are opened at the same time. */
const OPENED_AT_ONCE = 4;

/** How long to open pages before saying how far it is. */
const OPEN_FOR_MS = 2000;

/** Pages can change without the CMS, such as with the date, so they are opened again after this. */
const REMEMBER_MS = 15 * 60 * 1000;

/** How many of the phrases from Google are named for each page. */
const MAX_CONTESTED = 5;

/** More redirects than this, one after the other, never lead anywhere: browsers give up as well. */
const MAX_REDIRECTS = 20;

/** What takes long to find out. It is kept until something changes that the pages show. */
interface Memory {
	/** What the site had when it was found out. */
	state: string;
	startedAt: number;
	/** What the pages had when they were opened, by their path. */
	pages: Map<string, { status: number; headings?: PageHeadings; text?: PageText }>;
	/** What Google said, once it was asked. */
	contested?: FromGoogle<ContestedPhrase[]>;
}

/** Where visitors of a path end up. */
interface Destination {
	/** The page or item there. Undefined for what isn't checked, like a route of the app. */
	path?: string;
	/** The path that nothing answers, if it leads nowhere. */
	lost?: string;
	/** Of the redirects on the way. */
	types: RedirectType[];
}

/** Something that is checked: what is live, or its draft. */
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
	const language = findLanguage(config.locale);
	const memories = new Map<ContentVersion, Memory>();
	const toVersion = (drafts = false): ContentVersion => (drafts ? 'draft' : 'published');

	return {
		/**
		 * Looks for problems in everything that is live, or in all drafts. What takes long is only in it as far as
		 * `checkMore` found it out: the `progress` of the report says if there is more.
		 */
		async check({ page, problem, drafts }: SeoQuery, site: SeoSite): Promise<SeoReport> {
			const { results, ...state } = await findProblems(site, toVersion(drafts));
			const has = ({ problems }: SeoResult, kind: SeoProblemKind) =>
				problems.some((problem) => problem.kind === kind);
			const counts = Object.fromEntries(
				(Object.keys(SEO_PROBLEMS) as SeoProblemKind[]).map((kind) => [
					kind,
					results.filter((result) => has(result, kind)).length
				])
			) as SeoReport['counts'];

			const found = problem ? results.filter((result) => has(result, problem)) : results;
			const list = await paginate(page, Promise.resolve(found.length), ({ limit, offset }) =>
				Promise.resolve(found.slice(offset, offset + limit))
			);
			return { ...list, counts, ...state };
		},

		/** Opens more of the pages for a short time, and asks Google once all of them were opened. */
		async checkMore(
			{ open, isConnected, findContested }: Pick<SeoSite, 'open' | 'isConnected' | 'findContested'>,
			drafts?: boolean
		): Promise<void> {
			const version = toVersion(drafts);
			// Before anything is read, so that what changes meanwhile is checked again.
			const current = await recall(version);
			const queue = findOpened(await findSources(version)).filter(
				({ path }) => !current.pages.has(path)
			);
			const end = Date.now() + OPEN_FOR_MS;
			const work = async () => {
				while (Date.now() < end) {
					const source = queue.shift();
					if (!source) return;
					const { status, html } = await open(source.path);
					const isRead = status < 400 && !!html;
					current.pages.set(source.path, {
						status,
						headings: isRead ? findHeadings(html) : undefined,
						text: isRead && language ? readPageText(html) : undefined
					});
				}
			};
			await Promise.all(Array.from({ length: OPENED_AT_ONCE }, work));
			if (!queue.length && !current.contested && (await isConnected())) {
				current.contested = await findContested();
			}
		}
	};

	/** What is known about the site as it is now. */
	async function recall(version: ContentVersion): Promise<Memory> {
		const state = await getState(version);
		const known = memories.get(version);
		if (known?.state === state && Date.now() - known.startedAt <= REMEMBER_MS) return known;
		const memory: Memory = { state, startedAt: Date.now(), pages: new Map() };
		memories.set(version, memory);
		return memory;
	}

	/** Changes with everything in the CMS that pages can show. For what is live, drafts don't count. */
	async function getState(version: ContentVersion): Promise<string> {
		const digest = (...values: unknown[]) =>
			sql`md5(concat_ws(' ', ${sql.join(
				values.map((value) => sql`${value}`),
				sql`, `
			)}))`;
		const states = [
			sql`(select string_agg(${digest(pages.path, pages[version])}, '' order by ${pages.id})
				from ${pages} where ${pages[version]} is not null)`,
			sql`(select string_agg(${digest(items.slug, items[version])}, '' order by ${items.id})
				from ${items} where ${items[version]} is not null)`,
			sql`(select string_agg(${digest(sharedBlocks[version])}, '' order by ${sharedBlocks.id})
				from ${sharedBlocks})`,
			sql`(select string_agg(${digest(layouts.name, layouts[version])}, '' order by ${layouts.name})
				from ${layouts})`,
			sql`(select string_agg(${digest(mediaTable.folder, mediaTable.alt, mediaTable.decorative)}, ''
				order by ${mediaTable.id}) from ${mediaTable} where not ${mediaTable.upload})`,
			sql`(select ${siteSettings.maintenance}::text from ${siteSettings})`
		];
		// An empty one must not look like the one after it.
		const all = states.map((state) => sql`coalesce(${state}, '')`);
		const [row] = await db.execute<{ state: string }>(
			sql`select md5(concat_ws('/', ${sql.join(all, sql`, `)})) as state`
		);
		return row?.state ?? '';
	}

	async function findProblems(
		site: SeoSite,
		version: ContentVersion
	): Promise<
		Pick<SeoReport, 'progress' | 'unopened' | 'googleProblem'> & { results: SeoResult[] }
	> {
		const [{ pages: opened, contested }, isConnected] = await Promise.all([
			recall(version),
			site.isConnected()
		]);
		const sources = await findSources(version);
		const follow = createFollower(sources, site);
		const findTextProblems = checkTexts(opened);
		const findOverlap = checkOverlap(sources, (isConnected && contested?.data) || []);
		const [findAltProblem, links, redirectResults] = await Promise.all([
			checkImages(sources),
			checkLinks(sources, follow, version),
			checkRedirects(sources, follow, site, version)
		]);
		const searched = sources.filter(isSearched);
		const byTitle = groupPaths(searched, ({ head }) => toKey(head.title));
		const byDescription = groupPaths(searched, ({ head }) => toKey(head.description));

		const results = sources
			.map((source): SeoResult => {
				const { result, hidden } = source;
				// Nobody finds what is hidden in search results, and often it isn't linked on purpose.
				return {
					...result,
					problems: [
						...(isSearched(source) ? checkHead(source, byTitle, byDescription) : []),
						...links.findProblems(source),
						...findTextProblems(source),
						...findOverlap(source),
						...findAltProblem(source),
						...(isSearched(source) &&
						source.path !== '/' &&
						!source.isListed &&
						!links.isLinked(source.path)
							? [{ kind: 'unlinked' as const, text: m.nothing_on_the_site_links_to_it() }]
							: []),
						...(hidden ? [{ kind: 'hidden' as const, text: hidden }] : [])
					]
				};
			})
			.concat(redirectResults)
			.filter(({ problems }) => problems.length)
			.sort((a, b) => getRank(a) - getRank(b) || compare(a.label, b.label));

		const wanted = findOpened(sources);
		const done = wanted.filter(({ path }) => opened.has(path));
		// During maintenance, every page only has a message.
		const refused = done.filter(({ path }) => opened.get(path)?.status === 503);
		const isDone = done.length === wanted.length && (!isConnected || !!contested);
		return {
			results,
			progress: isDone ? undefined : { opened: done.length, pages: wanted.length },
			unopened: searched.filter(({ failed }) => !failed).length - wanted.length + refused.length,
			googleProblem: isConnected ? contested?.problem : undefined
		};
	}

	/**
	 * The pages to open: those that search engines can list, as their texts come from the app's
	 * components. Those that fail are reported anyway.
	 */
	function findOpened(sources: Source[]): Searched[] {
		return sources
			.filter(isSearched)
			.filter(({ failed }) => !failed)
			.slice(0, MAX_OPENED_PAGES);
	}

	/** Everything that has the version, and what is in it. */
	async function findSources(version: ContentVersion): Promise<Source[]> {
		const [rows, templates] = await Promise.all([
			db
				.select({
					id: pages.id,
					path: pages.path,
					collection: pages.collection,
					page: sql`${pages[version]}`.mapWith(pages.draft),
					focus: pages.focus,
					hasChanges: sql<boolean>`${pages.draft} is distinct from ${pages.published}`,
					isErrorPage: sql<boolean>`${selectsErrorPage(db)}`
				})
				.from(pages)
				.where(isNotNull(pages[version])),
			getTemplates(db, undefined, version)
		]);
		const sharedIds = [...new Set(rows.flatMap(({ page }) => findSharedIds(page.blocks)))];
		const layoutNames = [...new Set(rows.map(({ page }) => page.layout))];
		const [sharedRows, layoutRows] = await Promise.all([
			sharedIds.length
				? db
						.select({
							id: sharedBlocks.id,
							name: sharedBlocks.name,
							content: sharedBlocks[version],
							hasChanges: sql<boolean>`${sharedBlocks.draft} is distinct from ${sharedBlocks.published}`
						})
						.from(sharedBlocks)
						.where(inArray(sharedBlocks.id, sharedIds))
				: [],
			layoutNames.length
				? db
						.select({
							name: layouts.name,
							content: layouts[version],
							hasChanges: sql<boolean>`${layouts.draft} is distinct from ${layouts.published}`
						})
						.from(layouts)
						.where(inArray(layouts.name, layoutNames))
				: []
		]);
		const shared = new Map(
			sharedRows.flatMap(({ id, content }) => (content ? [[id, content] as const] : []))
		);

		const own = rows.map(
			({ id, path, collection, page, focus, hasChanges, isErrorPage }): Source => {
				const { title, description = '', index = true, loginRequired = false } = page;
				// What is in shared blocks and layouts is reported once, for themselves.
				const content = insertShared(page, new Map());
				return {
					result: { type: 'page', id, label: path, title, hasChanges },
					images: findInPage(config, content, undefined, findMediaIds),
					links: findInPage(config, content, undefined, findLinksIn),
					...(collection || isErrorPage ? {} : { path, head: { title, description } }),
					focus: focus ?? undefined,
					...((index && !loginRequired) || isErrorPage
						? {}
						: { hidden: sayHidden(!!collection, loginRequired) })
				};
			}
		);
		const parts = [
			...layoutRows.flatMap(({ name, content, hasChanges }): Source[] => {
				const definition = content && findLayout(config, name)?.definition;
				if (!definition) return [];
				const label = getLabel(definition);
				return [
					{
						result: { type: 'layout', id: name, label, title: m.layout_label(), hasChanges },
						...findContent(definition.fields, content.data)
					}
				];
			}),
			...sharedRows.flatMap(({ id, name, content, hasChanges }): Source[] => {
				const definition = content && findBlock(config, content.type)?.definition;
				if (!definition) return [];
				return [
					{
						result: {
							type: 'shared-block',
							id,
							label: name,
							title: m.shared_block_label(),
							hasChanges
						},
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
		const states = new Map(
			(
				await db
					.select({
						id: items.id,
						focus: items.focus,
						hasChanges: sql<boolean>`${items.draft} is distinct from ${items.published}`
					})
					.from(items)
					.where(isNotNull(items[version]))
			).map(({ id, ...state }) => [id, state])
		);

		for (const collection of getPublicCollections(config)) {
			const { name, fields } = collection;
			const template = rows.find((row) => row.collection === name)?.page;
			for await (const { item, head, failed } of findItemPages(
				db,
				config,
				media,
				collection,
				templates,
				version
			)) {
				const { id, slug, url, data } = item;
				for (const reference of findReferences(fields, data)) related.add(reference.id);
				const summary = summarize(fields, data);
				const title = head?.title || summary || template?.title || slug;
				const hasPage = url !== undefined && !taken.has(url);
				found.push({
					result: {
						type: 'item',
						id,
						collection: name,
						label: url ?? summary ?? slug,
						title,
						hasChanges: states.get(id)?.hasChanges
					},
					...findContent(fields, data),
					path: hasPage ? url : undefined,
					failed: hasPage && failed,
					focus: states.get(id)?.focus ?? undefined,
					...(hasPage && template?.index !== false && !template?.loginRequired
						? {
								head: {
									title,
									description: head?.description || template?.description || ''
								}
							}
						: {}),
					...(hasPage && head?.index === false ? { hidden: m.hidden_in_its_own_fields() } : {}),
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
				? [{ kind: 'alt', text: m.images_without_alt_text({ names: nameSome(names) }) }]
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
		{ isAppPath }: SeoSite,
		version: ContentVersion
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
			getTemplates(db, undefined, version)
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
			if (lost !== undefined) return m.leads_nowhere({ lost });
			// One that is temporary may end, so it is right to go through it.
			if (types[0] === 'permanent') {
				return end === undefined
					? m.leads_to_another_redirect()
					: m.leads_to_another_redirect_send_it_to({ end });
			}
		};

		return Promise.all(
			rows.map(async ({ id, from, to }): Promise<SeoResult> => {
				const text = await findProblem(to);
				return {
					type: 'redirect',
					id,
					label: from,
					title: to === null ? m.gone_for_good() : m.redirect_to({ to }),
					problems: text ? [{ kind: 'redirects', text }] : []
				};
			})
		);
	}

	/** Checks the pages that were opened. */
	function checkTexts(opened: Memory['pages']) {
		return (source: Source): SeoProblem[] => {
			const page = isSearched(source) && opened.get(source.path);
			if (!page) return [];
			const { path, head, focus = NO_FOCUS } = source;
			const { status, headings, text } = page;
			if (status === 503) return [];
			if (status >= 400)
				return [{ kind: 'errors', text: m.the_page_doesnt_open_error({ status }) }];

			const problems: SeoProblem[] = (headings ? findHeadingProblems(headings) : []).map(
				(text) => ({ kind: 'headings', text })
			);
			if (!text || !language) return problems;
			const check = checkText(text, { ...head, path }, focus, language);
			const missing = describeMissing(focus.phrase, check.placements);
			const phrases = [...(missing ? [missing] : []), ...check.phrases.map(describeFinding)];
			return [
				...problems,
				...phrases.map((text) => ({ kind: 'phrases' as const, text })),
				...check.readability.map((finding) => ({
					kind: 'readability' as const,
					text: describeFinding(finding)
				}))
			];
		};
	}

	/** Looks for pages that compete for the same phrase: those that editors chose, and what Google says. */
	function checkOverlap(sources: Source[], contested: ContestedPhrase[]) {
		const toPhraseKey = (phrase: string) => getPhraseKey(phrase, language);
		/** The paths that have each phrase as their main one. */
		const byPhrase = groupPaths(sources.filter(isSearched), ({ focus }) =>
			toPhraseKey(focus?.phrase ?? '')
		);
		const shown = new Map<string, ContestedPhrase[]>();
		for (const phrase of contested) {
			for (const path of phrase.paths) shown.set(path, [...(shown.get(path) ?? []), phrase]);
		}

		return (source: Source): SeoProblem[] => {
			if (!isSearched(source)) return [];
			const { path, focus = NO_FOCUS } = source;
			const findOthers = (phrase: string) => {
				const key = toPhraseKey(phrase);
				// Those without a phrase don't compete.
				return key ? nameOthers(byPhrase.get(key) ?? new Set(), path) : '';
			};
			const same = findOthers(focus.phrase);
			const texts = [
				...(same ? [m.same_main_phrase_as({ same, phrase: focus.phrase })] : []),
				...focus.more.flatMap((phrase) => {
					const others = findOthers(phrase);
					return others ? [m.is_the_main_phrase_of({ phrase, others })] : [];
				}),
				...(shown.get(normalizePath(path)) ?? []).slice(0, MAX_CONTESTED).map(({ phrase, paths }) =>
					m.for_google_also_shows({
						phrase,
						names: nameSome(paths.filter((other) => other !== path))
					})
				)
			];
			return texts.map((text) => ({ kind: 'overlap', text }));
		};
	}

	/** Follows every link on the site. Those to other sites aren't checked. */
	async function checkLinks(
		sources: Source[],
		followPath: (path: string) => Promise<Destination>,
		version: ContentVersion
	) {
		const all = [...new Set(sources.flatMap(({ links }) => links))];
		const chosen = [...new Set(all.flatMap((link) => toChosen(link) ?? []))];
		const livePaths = await getLinkPaths(db, config, chosen, version);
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
						? [
								{
									kind: 'links' as const,
									text: m.links_that_lead_nowhere({ names: nameSome(broken) })
								}
							]
						: []),
					...(redirected.length
						? [
								{
									kind: 'redirects' as const,
									text: m.links_to_addresses_that_moved({ names: nameSome(redirected) })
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
				if (title === undefined) return { broken: m.one_that_was_deleted() };
				return {
					broken: m.link_named({
						title,
						problem: version === 'draft' ? m.without_an_address() : m.not_live()
					})
				};
			}

			const path = toOwnPath(link);
			if (path === undefined) return {};
			const { path: end, lost, types } = await followPath(path);
			if (lost !== undefined) return { broken: path };
			return {
				path: end,
				redirected: types[0] === 'permanent' ? (end ? m.link_now({ path, end }) : path) : undefined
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
	byTitle: ReadonlyMap<string, ReadonlySet<string>>,
	byDescription: ReadonlyMap<string, ReadonlySet<string>>
): SeoProblem[] {
	const problems: SeoProblem[] = [];
	const report = (kind: SeoProblemKind, text: string) => problems.push({ kind, text });
	const findOthers = (paths: ReadonlyMap<string, ReadonlySet<string>>, text: string) =>
		nameOthers(paths.get(toKey(text)) ?? new Set(), path);

	if (failed) report('errors', m.the_sites_code_for_this_page_fails());
	if (title.length > TITLE_LENGTH) {
		report('title', m.title_may_be_cut_off_characters({ count: title.length }));
	}
	const sameTitle = findOthers(byTitle, title);
	if (sameTitle) report('title', m.same_title_as({ sameTitle }));

	if (!description) report('description', m.no_description());
	else {
		if (description.length > DESCRIPTION_LENGTH) {
			report('description', m.description_may_be_cut_off_characters({ count: description.length }));
		}
		const same = findOthers(byDescription, description);
		if (same) report('description', m.same_description_as({ same }));
	}
	return problems;
}

const toKey = (text: string) => text.trim().toLowerCase();

/** The paths that have the same key. */
function groupPaths(
	sources: Searched[],
	getKey: (source: Searched) => string
): Map<string, Set<string>> {
	const groups = new Map<string, Set<string>>();
	for (const source of sources) {
		const key = getKey(source);
		const group = groups.get(key);
		if (group) group.add(source.path);
		else groups.set(key, new Set([source.path]));
	}
	return groups;
}

/** Why search engines can't list a page. */
function sayHidden(isTemplate: boolean, loginRequired: boolean): string {
	if (loginRequired) return m.only_for_visitors_who_are_logged_in();
	return isTemplate ? m.all_of_its_items_are_hidden() : m.hidden_in_its_settings();
}

/**
 * Where a result goes in the list. What only has sentences that are hard to read goes below the rest,
 * as that matters less. Being hidden is often on purpose, so that goes last.
 */
function getRank({ problems }: SeoResult): number {
	if (problems.every(({ kind }) => kind === 'hidden')) return 2;
	return problems.every(({ kind }) => kind === 'readability') ? 1 : 0;
}

const compare = (a: string, b: string) => a.localeCompare(b, 'en');
