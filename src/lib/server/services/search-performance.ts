import { SITEMAP_PATH } from '../../core/paths.js';
import type {
	FromGoogle,
	IndexStatus,
	SearchNumbers,
	SearchPerformance,
	SearchPerformanceQuery,
	SearchRow,
	SitemapStatus
} from '../../core/search-performance.js';
import { SearchConsoleError, type AnalyticsRow, type SearchConsole } from '../search-console.js';

export type SearchPerformanceService = ReturnType<typeof createSearchPerformanceService>;

/** Google needs about this long until the numbers of a day are final. */
const DELAY_DAYS = 3;
/** Google changes them about once a day, and has a limit of requests. */
const KEEP_MS = 15 * 60 * 1000;
const MAX_KEPT = 200;
const MAX_ROWS = 25;
const DAY_MS = 24 * 60 * 60 * 1000;

const NOTHING: SearchNumbers = { clicks: 0, impressions: 0, ctr: 0, position: 0 };

/** Shows what Google Search Console knows. Saves nothing. */
export function createSearchPerformanceService(google: SearchConsole | undefined, origin: string) {
	/** The address of the home page, which is what Search Console calls the site. */
	const site = new URL('/', origin).href;
	const kept = new Map<string, { value: Promise<unknown>; until: number }>();

	/** Asks again only after a while. */
	function keep<T>(key: string, load: () => Promise<T>): Promise<T> {
		const known = kept.get(key);
		// The key says what the value is.
		if (known && known.until > Date.now()) return known.value as Promise<T>;
		const value = load();
		kept.delete(key);
		kept.set(key, { value, until: Date.now() + KEEP_MS });
		value.catch(() => kept.delete(key));
		for (const oldest of kept.keys()) {
			if (kept.size <= MAX_KEPT) break;
			kept.delete(oldest);
		}
		return value;
	}

	async function ask<T>(load: (google: SearchConsole) => Promise<T>): Promise<FromGoogle<T>> {
		if (!google) return { problem: 'Search Console is not set up.' };
		try {
			return { data: await load(google) };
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
		/** Whether the app has a key for Search Console. */
		isSet: !!google,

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

			return ask((google) =>
				keep(`performance ${from} ${to} ${page}`, async () => {
					const [total, previous, byDay, phrases, pages] = await Promise.all([
						google.query(site, { ...range, page }),
						google.query(site, { ...before, page }),
						google.query(site, { ...range, page, dimensions: ['date'], limit: days }),
						google.query(site, { ...range, page, dimensions: ['query'], limit: MAX_ROWS }),
						page ? [] : google.query(site, { ...range, dimensions: ['page'], limit: MAX_ROWS })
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
				})
			);
		},

		/** Whether Google shows a page in its results. */
		inspect(path: string): Promise<FromGoogle<IndexStatus>> {
			const url = toUrl(path);
			return ask((google) =>
				keep(`inspection ${url}`, async () => {
					const { indexStatusResult: status, inspectionResultLink: link } = await google.inspect(
						site,
						url
					);
					const { googleCanonical } = status;
					return {
						isIndexed: status.verdict === 'PASS',
						text: status.coverageState ?? 'Google says nothing about it',
						crawledAt: toDate(status.lastCrawlTime),
						canonical: googleCanonical && googleCanonical !== url ? googleCanonical : undefined,
						link: link?.startsWith('https://') ? link : undefined
					};
				})
			);
		},

		/** Null if it was never submitted. */
		getSitemap(): Promise<FromGoogle<SitemapStatus | null>> {
			return ask(async (google) => {
				const sitemap = await google.getSitemap(site, toUrl(SITEMAP_PATH));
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
			return ask(async (google) => {
				await google.submitSitemap(site, toUrl(SITEMAP_PATH));
				return true;
			});
		}
	};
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
