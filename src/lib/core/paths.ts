/** Where the admin panel lives. The app has to add its route there. */
export const ADMIN_PATH = '/_/admin';

/** Turns `about/`, `/about` and `about` into `/about`. An empty path is the home page, `/`. */
export function normalizePath(path: string): string {
	return '/' + path.split('/').filter(Boolean).join('/');
}

/** Paths starting with an underscore belong to the CMS (`/_`) and SvelteKit (`/_app`). */
export function isReservedPath(path: string): boolean {
	return normalizePath(path).startsWith('/_');
}
