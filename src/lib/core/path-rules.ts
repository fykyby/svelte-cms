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
		return `Paths starting with "/_", "${SITEMAP_PATH}" and "${ROBOTS_PATH}" are reserved`;
	}
	if (segments.some((segment) => segment === '.' || segment === '..')) {
		return 'A path can\'t contain "." or ".." on its own';
	}
	if (!segments.every((segment) => /^[\p{L}\p{N}._~-]*$/u.test(segment))) {
		return 'Use only letters, numbers, dashes, dots and slashes';
	}
}
