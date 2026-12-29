import { form, query } from '$app/server';
import {
	redirectIdSchema,
	redirectMovedPageSchema,
	saveRedirectSchema
} from '../core/redirects.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireAdmin } from '../server/guard.js';

export const listRedirects = query(async () => {
	await requireAdmin();
	return (await getServices()).redirects.list();
});

/** Creates a redirect, or changes the one with the id. */
export const saveRedirect = form(saveRedirectSchema, async (input, issue) => {
	await requireAdmin();
	const { redirects } = await getServices();

	const id = await orInvalid(redirects.save(input), issue.from);
	await listRedirects().refresh();
	return { id };
});

/** Redirects the path a page had before to the one it has now. */
export const redirectMovedPage = form(redirectMovedPageSchema, async ({ id, from }) => {
	await requireAdmin();
	await orInvalid((await getServices()).redirects.followPage(id, from));
	await listRedirects().refresh();
	return { id };
});

export const deleteRedirect = form(redirectIdSchema, async ({ id }) => {
	await requireAdmin();
	await (await getServices()).redirects.delete(id);
	await listRedirects().refresh();
	return { id };
});
