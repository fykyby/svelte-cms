/** Where to go after logging in, in an address like `/login?next=/account`. */
export const NEXT_PARAM = 'next';

/** The address of the page to log in, which leads to `next` after that. */
export const withNext = (signInPath: string, next?: string): string =>
	next ? `${signInPath}?${NEXT_PARAM}=${encodeURIComponent(next)}` : signInPath;

/** Only the path of what sent someone to a page of the same site, without a hash. */
export function readReferrer(value: string | null, origin: string): string | undefined {
	const url = value && URL.canParse(value) ? new URL(value) : undefined;
	return url?.origin === origin ? url.pathname + url.search : undefined;
}

/**
 * A path from an address, or the fallback if it leads to another site: anyone can make a link with
 * one, and visitors would trust the page that they get after logging in.
 */
export function readNext(value: unknown, fallback = '/'): string {
	if (typeof value !== 'string' || !value.startsWith('/')) return fallback;
	const base = 'http://site.invalid';
	// Browsers ignore line breaks, and read `\` like `/`, so only the parsed address says where it leads.
	const url = URL.canParse(value, base) ? new URL(value, base) : undefined;
	return url?.origin === base && !url.pathname.startsWith('//')
		? url.pathname + url.search + url.hash
		: fallback;
}
