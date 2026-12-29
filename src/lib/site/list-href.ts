import { page } from '$app/state';
import { changeListParams } from '../core/visitors.js';

/**
 * The address of the current page with other choices for its lists, such as `{ page: 2 }` or
 * `{ category: 'news' }`. The other choices stay, but it starts at the first page unless it says
 * which one. Undefined leaves a choice out.
 */
export const listHref = (changes: Record<string, string | number | undefined>): string =>
	changeListParams(page.url, changes);
