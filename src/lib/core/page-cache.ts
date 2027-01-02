import * as v from 'valibot';
import { m } from '../paraglide/messages.js';

/** How long a page can be kept at most, in seconds. */
export const CACHE_TIMES = [
	{ seconds: 60, label: () => m.minutes({ count: 1 }) },
	{ seconds: 5 * 60, label: () => m.minutes({ count: 5 }) },
	{ seconds: 15 * 60, label: () => m.minutes({ count: 15 }) },
	{ seconds: 60 * 60, label: m.one_hour },
	{ seconds: 24 * 60 * 60, label: m.one_day }
];

export const DEFAULT_CACHE_SECONDS = 60;

/** What admins choose for the pages that the server keeps in memory. */
export interface PageCacheSettings {
	enabled: boolean;
	seconds: number;
}

export interface PageCacheInfo {
	/** Finished pages, their answers for links inside the site, and the content of pages. */
	entries: number;
	bytes: number;
	maxBytes: number;
}

export const savePageCacheSchema = v.object({
	enabled: v.optional(v.boolean(), false),
	/** Text, as it comes from a menu. */
	seconds: v.pipe(
		v.string(m.choose_a_time),
		v.transform(Number),
		v.check((seconds) => CACHE_TIMES.some((time) => time.seconds === seconds), m.choose_a_time)
	)
});

export const describeCacheTime = (seconds: number): string =>
	CACHE_TIMES.find((time) => time.seconds === seconds)?.label() ?? m.seconds({ seconds });
