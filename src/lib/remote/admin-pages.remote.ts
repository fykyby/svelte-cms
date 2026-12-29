import { error, invalid } from '@sveltejs/kit';
import * as v from 'valibot';
import { form, query } from '$app/server';
import { ContentError } from '../core/content.js';
import { savePageSchema } from '../core/page-draft.js';
import { editPageSchema, pageIdSchema, pageSettingsSchema } from '../core/page-settings.js';
import { getServices } from '../server/context.js';
import { requireAdmin } from '../server/guard.js';
import { PathTakenError } from '../server/services/pages.js';

/** Every page, drafts included. */
export const listPages = query(async () => {
	await requireAdmin();
	return (await getServices()).pages.list();
});

/** A page's draft, for the editor. */
export const getPageDraft = query(v.string(), async (id) => {
	await requireAdmin();
	const { pages } = await getServices();
	const page = v.is(pageIdSchema, { id }) ? await pages.getDraft(id) : undefined;

	if (!page) error(404, 'Page not found');
	return page;
});

/*
 * Every form returns the page's id. `submit()` also counts a redirect to the login page as a success,
 * so the admin panel must check that there is a `result` before it says that something was saved.
 */

export const createPage = form(pageSettingsSchema, async (settings, issue) => {
	await requireAdmin();
	const { pages } = await getServices();

	const id = await orInvalid(pages.create(settings), issue.path);
	await listPages().refresh();
	return { id };
});

export const editPage = form(editPageSchema, async ({ id, ...settings }, issue) => {
	await requireAdmin();
	const { pages } = await getServices();

	await orInvalid(pages.updateSettings(id, settings), issue.path);
	await refreshPage(id);
	return { id };
});

/** Saves the draft's blocks. The live page doesn't change. */
export const savePage = form(savePageSchema, async ({ id, blocks }) => {
	await requireAdmin();
	const { pages } = await getServices();

	await orInvalid(pages.saveBlocks(id, blocks));
	await refreshPage(id);
	return { id };
});

export const deletePage = form(pageIdSchema, async ({ id }) => {
	await requireAdmin();
	await (await getServices()).pages.delete(id);
	await listPages().refresh();
	return { id };
});

export const publishPage = form(pageIdSchema, async ({ id }) => {
	await requireAdmin();
	await orInvalid((await getServices()).pages.publish(id));
	await refreshPage(id);
	return { id };
});

/** Takes the page offline. Its draft stays. */
export const unpublishPage = form(pageIdSchema, async ({ id }) => {
	await requireAdmin();
	await orInvalid((await getServices()).pages.unpublish(id));
	await refreshPage(id);
	return { id };
});

async function refreshPage(id: string): Promise<void> {
	await Promise.all([listPages().refresh(), getPageDraft(id).refresh()]);
}

/** Shows mistakes in the content as errors in the form. Anything else is a real failure. */
async function orInvalid<T>(
	action: Promise<T>,
	pathIssue?: (message: string) => Parameters<typeof invalid>[number]
): Promise<T> {
	try {
		return await action;
	} catch (error) {
		if (error instanceof PathTakenError && pathIssue) invalid(pathIssue(error.message));
		if (error instanceof ContentError) invalid(error.message);
		throw error;
	}
}
