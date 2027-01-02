import { m } from '../paraglide/messages.js';

// Apart from `paths.ts`, which imports the lists: they need these rules for slugs, and would import
// each other in a circle.

/** Where search engines look for these. They can't be under `/_`. */
export const SITEMAP_PATH = '/sitemap.xml';
export const ROBOTS_PATH = '/robots.txt';

/** Turns `about/`, `/about` and `about` into `/about`. An empty path is the home page, `/`. */
export function normalizePath(path: string): string {
	return '/' + path.split('/').filter(Boolean).join('/');
}

/**
 * Paths starting with an underscore belong to the CMS (`/_`) and SvelteKit (`/_app`). The CMS also
 * answers at the ones for search engines.
 */
export function isReservedPath(path: string): boolean {
	const normalized = normalizePath(path);
	return normalized.startsWith('/_') || normalized === SITEMAP_PATH || normalized === ROBOTS_PATH;
}

/** Why a page can't have this path, or undefined if it can. */
export function findPathProblem(path: string): string | undefined {
	const segments = normalizePath(path).split('/').slice(1);

	if (isReservedPath(path)) {
		return m.paths_starting_with_and_are_reserved({
			sitemapPath: SITEMAP_PATH,
			robotsPath: ROBOTS_PATH
		});
	}
	if (segments.some((segment) => segment === '.' || segment === '..')) {
		return m.a_path_cant_contain_or_on_its();
	}
	if (!segments.every((segment) => /^[\p{L}\p{N}._~-]*$/u.test(segment))) {
		return m.use_only_letters_numbers_dashes_dots_and();
	}
}
