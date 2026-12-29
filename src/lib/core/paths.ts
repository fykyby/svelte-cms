/** Where the admin panel lives. The app has to add its route there. */
export const ADMIN_PATH = '/_/admin';
export const LOGIN_PATH = `${ADMIN_PATH}/login`;
export const SIGN_UP_PATH = `${ADMIN_PATH}/sign-up`;

export const LAYOUTS_PATH = `${ADMIN_PATH}/layouts`;
export const REDIRECTS_PATH = `${ADMIN_PATH}/redirects`;

/** Where a layout is edited. */
export function layoutEditorPath(name: string): string {
	return `${LAYOUTS_PATH}/${encodeURIComponent(name)}`;
}

/** The list of pages, opened at one of its own pages. */
export function pageListPath(listPage: number): string {
	return ADMIN_PATH + listQuery(listPage);
}

/** Where a page is edited. Keeps which page of the list was open, for the way back. */
export function editorPath(id: string, listPage: number): string {
	return `${ADMIN_PATH}/pages/${id}${listQuery(listPage)}`;
}

function listQuery(listPage: number): string {
	return listPage > 1 ? `?page=${listPage}` : '';
}

/** Turns `about/`, `/about` and `about` into `/about`. An empty path is the home page, `/`. */
export function normalizePath(path: string): string {
	return '/' + path.split('/').filter(Boolean).join('/');
}

/** Paths starting with an underscore belong to the CMS (`/_`) and SvelteKit (`/_app`). */
export function isReservedPath(path: string): boolean {
	return normalizePath(path).startsWith('/_');
}

/** Why a page can't have this path, or undefined if it can. */
export function findPathProblem(path: string): string | undefined {
	const segments = normalizePath(path).split('/').slice(1);

	if (isReservedPath(path)) return 'Paths starting with "/_" are reserved';
	if (segments.some((segment) => segment === '.' || segment === '..')) {
		return 'A path can\'t contain "." or ".." on its own';
	}
	if (!segments.every((segment) => /^[\p{L}\p{N}._~-]*$/u.test(segment))) {
		return 'Use only letters, numbers, dashes, dots and slashes';
	}
}
