import { m } from '../../paraglide/messages.js';
import { normalizePath, SITEMAP_PATH } from '../../core/paths.js';
import type {
	ContestedPhrase,
	FromGoogle,
	IndexStatus,
	SearchNumbers,
	SearchPerformance,
	SearchPerformanceQuery,
	SearchRow,
	SitemapStatus
} from '../../core/search-performance.js';
import type { AnalyticsRow } from '../google/api.js';
import { getLanguage } from '../../core/language.js';
import { SearchConsoleError } from '../google/send.js';
import type { OpenConnection, SearchConnectionService } from './search-connection.js';

export type SearchPerformanceService = ReturnType<typeof createSearchPerformanceService>;

/** Google needs about this long until the numbers of a day are final. */
const DELAY_DAYS = 3;
/** The numbers are final, but those of the last day can come late. */
const KEEP_NUMBERS_MS = 6 * 60 * 60 * 1000;
/** What Google knows about a page or the sitemap can change soon after an editor did something. */
const KEEP_STATUS_MS = 15 * 60 * 1000;
const SITEMAP_KEY = 'sitemap';
const MAX_KEPT = 200;
const MAX_ROWS = 25;
const CONTESTED_DAYS = 28;
/** The most rows that Google sends at once. */
const MAX_CONTESTED_ROWS = 25_000;
/** A page only competes if it is shown this often, and has this part of all impressions for a phrase. */
const MIN_IMPRESSIONS = 10;
const MIN_SHARE = 0.2;
const DAY_MS = 24 * 60 * 60 * 1000;

const NOTHING: SearchNumbers = { clicks: 0, impressions: 0, ctr: 0, position: 0 };

/** Shows what Google Search Console knows. Saves nothing. */
export function createSearchPerformanceService(
	connection: Pick<SearchConnectionService, 'open'>,
	origin: string
) {
	/** The address of the home page, which is what Search Console calls the site. */
	const site = new URL('/', origin).href;
	const kept = new Map<string, { value: Promise<unknown>; until: number }>();

	/** Asks again only after a while. */
	function keep<T>(key: string, ms: number, load: () => Promise<T>): Promise<T> {
		const known = kept.get(key);
		// The key says what the value is.
		if (known && known.until > Date.now()) return known.value as Promise<T>;
		const value = load();
		kept.delete(key);
		kept.set(key, { value, until: Date.now() + ms });
		value.catch(() => kept.delete(key));
		for (const oldest of kept.keys()) {
			if (kept.size <= MAX_KEPT) break;
			kept.delete(oldest);
		}
		return value;
	}

	/** The account and property are part of it, as another connection has other answers. */
	const toKey = ({ account, property }: OpenConnection, key: string) =>
		JSON.stringify([account, property, key]);

	/** `remember` says what is asked for, and how long to keep the answer. Left out if it has to be new. */
	async function ask<T>(
		remember: { key: string; ms: number } | undefined,
		load: (open: OpenConnection) => Promise<T>
	): Promise<FromGoogle<T>> {
		try {
			const open = await connection.open();
			if (!open) return { problem: m.search_console_is_not_connected() };
			const data = remember
				? keep(toKey(open, remember.key), remember.ms, () => load(open))
				: load(open);
			return { data: await data };
		} catch (error) {
			if (!(error instanceof SearchConsoleError)) throw error;
			return { problem: error.message };
		}
	}

	const toUrl = (path: string) => new URL(path, site).href;

	function toPageRow(row: AnalyticsRow): SearchRow {
		const [label = ''] = row.keys;
		const url = URL.canParse(label) ? new URL(label) : undefined;
		if (url?.origin !== new URL(site).origin) return { ...toNumbers(row), label };
		const path = url.pathname + url.search;
		return { ...toNumbers(row), label: readable(path), path };
	}

	return {
		/** Whether there is a Google account to ask with. */
		async isConnected(): Promise<boolean> {
			return !!(await connection.open());
		},

		/** How often the site, or one page of it, was found in the last days with final numbers. */
		getPerformance({
			period,
			path
		}: SearchPerformanceQuery): Promise<FromGoogle<SearchPerformance>> {
			const days = Number(period);
			const to = addDays(getToday(), -DELAY_DAYS);
			const from = addDays(to, 1 - days);
			const range = { startDate: from, endDate: to };
			const before = { startDate: addDays(from, -days), endDate: addDays(from, -1) };
			const page = path === undefined ? undefined : toUrl(path);

			const key = `performance ${from} ${to} ${page}`;
			return ask({ key, ms: KEEP_NUMBERS_MS }, async ({ api, property }) => {
				const [total, previous, byDay, phrases, pages] = await Promise.all([
					api.query(property, { ...range, page }),
					api.query(property, { ...before, page }),
					api.query(property, { ...range, page, dimensions: ['date'], limit: days }),
					api.query(property, { ...range, page, dimensions: ['query'], limit: MAX_ROWS }),
					page ? [] : api.query(property, { ...range, dimensions: ['page'], limit: MAX_ROWS })
				]);
				const found = new Map(byDay.map((row) => [row.keys[0], row]));
				return {
					from,
					to,
					total: toNumbers(total[0]),
					previous: toNumbers(previous[0]),
					// Google leaves out days without any.
					days: Array.from({ length: days }, (_, index) => {
						const date = addDays(from, index);
						const { clicks, impressions } = toNumbers(found.get(date));
						return { date, clicks, impressions };
					}),
					phrases: phrases.map((row) => ({ ...toNumbers(row), label: row.keys[0] ?? '' })),
					pages: pages.map(toPageRow)
				};
			});
		},

		/** The phrases that several pages of the site were found for. */
		getContested(): Promise<FromGoogle<ContestedPhrase[]>> {
			const to = addDays(getToday(), -DELAY_DAYS);
			const from = addDays(to, 1 - CONTESTED_DAYS);
			const key = `contested ${from} ${to}`;
			return ask({ key, ms: KEEP_NUMBERS_MS }, async ({ api, property }) => {
				const rows = await api.query(property, {
					startDate: from,
					endDate: to,
					dimensions: ['query', 'page'],
					limit: MAX_CONTESTED_ROWS
				});
				return findContested(rows, new URL(site).origin);
			});
		},

		/** Whether Google shows a page in its results. */
		inspect(path: string): Promise<FromGoogle<IndexStatus>> {
			const url = toUrl(path);
			// Google answers in the language of the admin panel.
			const key = `inspection ${getLanguage()} ${url}`;
			return ask({ key, ms: KEEP_STATUS_MS }, async ({ api, property }) => {
				const { indexStatusResult: status, inspectionResultLink: link } = await api.inspect(
					property,
					url
				);
				const { googleCanonical } = status;
				return {
					isIndexed: status.verdict === 'PASS',
					text: status.coverageState ?? m.google_says_nothing_about_it(),
					crawledAt: toDate(status.lastCrawlTime),
					canonical: googleCanonical && googleCanonical !== url ? googleCanonical : undefined,
					link: link?.startsWith('https://') ? link : undefined
				};
			});
		},

		/** Null if it was never submitted. */
		getSitemap(): Promise<FromGoogle<SitemapStatus | null>> {
			return ask({ key: SITEMAP_KEY, ms: KEEP_STATUS_MS }, async ({ api, property }) => {
				const sitemap = await api.getSitemap(property, toUrl(SITEMAP_PATH));
				if (!sitemap) return null;
				const { lastSubmitted, lastDownloaded, errors, warnings } = sitemap;
				return {
					submittedAt: toDate(lastSubmitted),
					readAt: toDate(lastDownloaded),
					errors,
					warnings
				};
			});
		},

		submitSitemap(): Promise<FromGoogle<boolean>> {
			return ask(undefined, async (open) => {
				await open.api.submitSitemap(open.property, toUrl(SITEMAP_PATH));
				kept.delete(toKey(open, SITEMAP_KEY));
				return true;
			});
		}
	};
}

function findContested(rows: AnalyticsRow[], origin: string): ContestedPhrase[] {
	/** How often each path was shown, by phrase. */
	const phrases = new Map<string, Map<string, number>>();
	for (const { keys, impressions } of rows) {
		const [phrase = '', address = ''] = keys;
		const url = URL.canParse(address) ? new URL(address) : undefined;
		if (url?.origin !== origin) continue;
		// The pages of a list and links to a part of a page don't compete with each other.
		const path = normalizePath(readable(url.pathname));
		const paths = phrases.get(phrase) ?? new Map<string, number>();
		paths.set(path, (paths.get(path) ?? 0) + impressions);
		phrases.set(phrase, paths);
	}
	return [...phrases].flatMap(([phrase, shown]) => {
		const total = [...shown.values()].reduce((sum, number) => sum + number, 0);
		const paths = [...shown]
			.filter(([, number]) => number >= MIN_IMPRESSIONS && number >= total * MIN_SHARE)
			.sort(([, a], [, b]) => b - a)
			.map(([path]) => path);
		return paths.length > 1 ? [{ phrase, paths }] : [];
	});
}

const toNumbers = (row: AnalyticsRow | undefined): SearchNumbers =>
	row
		? { clicks: row.clicks, impressions: row.impressions, ctr: row.ctr, position: row.position }
		: NOTHING;

function toDate(text: string | undefined): Date | undefined {
	const date = text ? new Date(text) : undefined;
	return date && !Number.isNaN(date.getTime()) ? date : undefined;
}

/** Google's days are those of California. */
const getToday = () =>
	new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());

const addDays = (date: string, days: number) =>
	new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

function readable(path: string): string {
	try {
		return decodeURI(path);
	} catch {
		// A stray `%`.
		return path;
	}
}
