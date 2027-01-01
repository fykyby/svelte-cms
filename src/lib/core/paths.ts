import { writeItemListQuery, type ItemListQuery } from './item-lists.js';
import { writePageListQuery, type PageListQuery } from './page-lists.js';

/** Where the admin panel lives, and its dashboard. The app has to add its route there. */
export const ADMIN_PATH = '/_/admin';
export const LOGIN_PATH = `${ADMIN_PATH}/login`;
/** Where those with two-factor authentication enter a code after their password. */
export const LOGIN_CODE_PATH = `${LOGIN_PATH}/code`;
export const SIGN_UP_PATH = `${ADMIN_PATH}/sign-up`;
export const FORGOT_PASSWORD_PATH = `${ADMIN_PATH}/forgot-password`;
/** The link in the email adds `?token=…`. */
export const RESET_PASSWORD_PATH = `${ADMIN_PATH}/reset-password`;

/** Where someone who was invited creates their account. The link adds `?token=…`. */
export const INVITATION_PATH = `${ADMIN_PATH}/invitation`;

export const PAGES_PATH = `${ADMIN_PATH}/pages`;
export const SHARED_BLOCKS_PATH = `${ADMIN_PATH}/shared-blocks`;
export const LAYOUTS_PATH = `${ADMIN_PATH}/layouts`;
export const COLLECTIONS_PATH = `${ADMIN_PATH}/collections`;
/** What visitors uploaded, a section of the Media page. */
export const UPLOADS_PATH = `${ADMIN_PATH}/media/uploads`;
export const REDIRECTS_PATH = `${ADMIN_PATH}/redirects`;
/** What could be better for search engines. */
export const SEO_PATH = `${ADMIN_PATH}/seo`;
/** How people find the site in Google, and how the site is connected to it. */
export const SEARCH_PERFORMANCE_PATH = `${SEO_PATH}/performance`;
/** What search engines and shared links get for the whole site. */
export const SEO_SETTINGS_PATH = `${SEO_PATH}/settings`;
/** Confirms a new email. The link in the email adds `?token=…`. */
export const CONFIRM_EMAIL_PATH = `${ADMIN_PATH}/confirm-email`;
/** The signed-in user's own account. */
export const ACCOUNT_PATH = `${ADMIN_PATH}/account`;
export const USERS_PATH = `${ADMIN_PATH}/users`;
/** The accounts of visitors, a section of the Users page. */
export const VISITORS_PATH = `${USERS_PATH}/visitors`;
export const SITE_SETTINGS_PATH = `${ADMIN_PATH}/settings`;

/** Where a shared block is edited. */
export function sharedBlockPath(id: string): string {
	return `${SHARED_BLOCKS_PATH}/${id}`;
}

/** Where a layout is edited. */
export function layoutEditorPath(name: string): string {
	return `${LAYOUTS_PATH}/${encodeURIComponent(name)}`;
}

/** The list of a collection's items, opened at a search, filters and one of its own pages. */
export function collectionPath(name: string, list: Partial<ItemListQuery> = {}): string {
	const query = writeItemListQuery({ search: '', page: 1, ...list });
	return `${COLLECTIONS_PATH}/${encodeURIComponent(name)}${query}`;
}

/** Where an item is edited. Keeps what the list showed, for the way back. */
export function itemEditorPath(
	name: string,
	id: string,
	list: Partial<ItemListQuery> = {}
): string {
	return `${collectionPath(name)}/${id}${writeItemListQuery({ search: '', page: 1, ...list })}`;
}

/** The list of pages, opened at a search, filters and one of its own pages. */
export function pageListPath(list: PageListQuery): string {
	return PAGES_PATH + writePageListQuery(list);
}

/** Where a page is edited. Keeps what the list showed, for the way back. */
export function editorPath(id: string, list: PageListQuery): string {
	return `${PAGES_PATH}/${id}${writePageListQuery(list)}`;
}

/** The site as it would be with every draft published. The path of a page comes after it. */
export const PREVIEW_PATH = '/_/preview';

/** Where editors see the draft of what is at a path, like `/_/preview/about`. */
export function previewPath(path: string): string {
	return path === '/' ? PREVIEW_PATH : PREVIEW_PATH + path;
}

/** Whose preview is at a path: `/about` for `/_/preview/about`. Undefined if it isn't a preview. */
export function readPreviewPath(path: string): string | undefined {
	const normalized = normalizePath(path);
	if (normalized !== PREVIEW_PATH && !normalized.startsWith(`${PREVIEW_PATH}/`)) return;
	return normalizePath(normalized.slice(PREVIEW_PATH.length));
}

/** Goes after the address of the editor of a page or item, to open it with what is there for SEO. */
export const SEO_HASH = '#seo';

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
