import { form, query, requested } from '$app/server';
import { bulkSchema } from '../core/bulk.js';
import { listSchema } from '../core/pagination.js';
import {
	redirectIdSchema,
	redirectMovedPageSchema,
	saveRedirectSchema
} from '../core/redirects.js';
import { changeEach } from '../server/bulk.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requirePermission } from '../server/guard.js';
import { MAX_REFRESHES } from '../server/pagination.js';

export const listRedirects = query(listSchema, async (options) => {
	await requirePermission('redirects.edit');
	return (await getServices()).redirects.list(options);
});

/*
 * Send the forms that can be used next to the list with `.updates(listRedirects)`. Only the browser
 * knows which search and page of it is open.
 */

/** Creates a redirect, or changes the one with the id. */
export const saveRedirect = form(saveRedirectSchema, async (input, issue) => {
	await requirePermission('redirects.edit');
	const { redirects } = await getServices();

	const id = await orInvalid(redirects.save(input), issue.from);
	await requested(listRedirects, MAX_REFRESHES).refreshAll();
	return { id };
});

/** Redirects the path a page had before to the one it has now. */
export const redirectMovedPage = form(redirectMovedPageSchema, async ({ id, from }) => {
	await requirePermission('redirects.edit');
	await orInvalid((await getServices()).redirects.followPage(id, from));
	return { id };
});

export const deleteRedirect = form(redirectIdSchema, async ({ id }) => {
	await requirePermission('redirects.edit');
	await (await getServices()).redirects.delete(id);
	await requested(listRedirects, MAX_REFRESHES).refreshAll();
	return { id };
});

/** Deletes several. */
export const deleteRedirects = form(bulkSchema, async ({ ids }) => {
	await requirePermission('redirects.edit');
	const { redirects } = await getServices();
	const result = await changeEach(ids, (id) => redirects.delete(id));
	await requested(listRedirects, MAX_REFRESHES).refreshAll();
	return result;
});
