import * as v from 'valibot';
import { addressSchema } from './pagination.js';

/** The periods that the admin panel offers, in days. They are whole weeks, as weekends are different. */
export const SEARCH_PERIODS = { '7': '7 days', '28': '28 days', '91': '3 months', '364': '1 year' };

export type SearchPeriod = keyof typeof SEARCH_PERIODS;

const DEFAULT_PERIOD: SearchPeriod = '28';

export const searchPerformanceSchema = v.object({
	period: v.picklist(Object.keys(SEARCH_PERIODS) as SearchPeriod[]),
	/** The path of a page, to leave out the others. */
	path: v.optional(addressSchema.entries.path)
});

export type SearchPerformanceQuery = v.InferOutput<typeof searchPerformanceSchema>;

export interface SearchNumbers {
	/** How often someone opened the site from the results. */
	clicks: number;
	/** How often it was in the results. */
	impressions: number;
	/** The part of the impressions with a click, from 0 to 1. */
	ctr: number;
	/** The average place in the results. 0 if it was never in them. */
	position: number;
}

export interface SearchRow extends SearchNumbers {
	/** A phrase, or the address of a page. */
	label: string;
	/** The path, if it is a page of this site. */
	path?: string;
}

/** A phrase that Google shows several pages for, so that they compete with each other. */
export interface ContestedPhrase {
	phrase: string;
	/** The one with the most impressions first. */
	paths: string[];
}

export interface SearchPerformance {
	/** The first and last day, like `2026-05-31`. */
	from: string;
	to: string;
	total: SearchNumbers;
	/** Of as many days before these. */
	previous: SearchNumbers;
	/** Every day, also without any. */
	days: { date: string; clicks: number; impressions: number }[];
	phrases: SearchRow[];
	/** Empty for a single page. */
	pages: SearchRow[];
}

/** What Google says, or why it says nothing. */
export type FromGoogle<T> =
	{ data: T; problem?: undefined } | { data?: undefined; problem: string };

/** How the app gets the numbers. */
export interface SearchConnection {
	/** With the Google account of an admin, or the key of a service account. Undefined if not set up. */
	kind?: 'login' | 'key';
	/** The email of the account. Undefined until one is connected. */
	account?: string;
	/** What Search Console calls the site. */
	property?: string;
	/** Where Google sends admins back to, which it has to know. */
	redirectUri: string;
}

/** How it went when an admin came back from Google. */
export const GOOGLE_LOGIN_RESULTS = [
	'connected',
	'denied',
	'incomplete',
	'expired',
	'failed'
] as const;

export type GoogleLoginResult = (typeof GOOGLE_LOGIN_RESULTS)[number];

export const chooseSearchPropertySchema = v.object({
	property: v.pipe(v.string(), v.nonEmpty('Choose a site'), v.maxLength(2000))
});

export interface IndexStatus {
	/** Whether search results can show the page. */
	isIndexed: boolean;
	/** In Google's words, such as `Submitted and indexed`. */
	text: string;
	/** When Google last opened the page. */
	crawledAt?: Date;
	/** The address that Google shows instead of this one. */
	canonical?: string;
	/** More about it in Search Console. */
	link?: string;
}

export interface SitemapStatus {
	submittedAt?: Date;
	/** When Google last read it. */
	readAt?: Date;
	errors: number;
	warnings: number;
}

/** Reads an address like `?period=91&page=/about`. */
export function readSearchQuery(url: {
	searchParams: Pick<URLSearchParams, 'get'>;
}): SearchPerformanceQuery {
	const period = url.searchParams.get('period');
	const path = url.searchParams.get('page');
	return {
		period: v.is(searchPerformanceSchema.entries.period, period) ? period : DEFAULT_PERIOD,
		...(path && v.is(searchPerformanceSchema.entries.path, path) ? { path } : {})
	};
}

/** The opposite: what goes after the path in an address. */
export function writeSearchQuery({ period, path }: SearchPerformanceQuery): string {
	const params = [
		period === DEFAULT_PERIOD ? '' : `period=${period}`,
		path ? `page=${encodeURIComponent(path)}` : ''
	];
	const query = params.filter(Boolean).join('&');
	return query && `?${query}`;
}

type DayNumbers = SearchPerformance['days'][number];

/** Adds up days, so that a chart of a long period stays readable. Each has the first of its days. */
export function groupDays(days: DayNumbers[], size: number): DayNumbers[] {
	return Array.from({ length: Math.ceil(days.length / size) }, (_, index) => {
		const group = days.slice(index * size, (index + 1) * size);
		const add = (key: 'clicks' | 'impressions') => group.reduce((sum, day) => sum + day[key], 0);
		return { date: group[0]?.date ?? '', clicks: add('clicks'), impressions: add('impressions') };
	});
}

/** How much a number changed, in percent. Undefined if there was nothing before. */
export function getChange(now: number, before: number): number | undefined {
	return before ? Math.round(((now - before) / before) * 100) : undefined;
}
