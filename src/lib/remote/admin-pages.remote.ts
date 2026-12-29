import { invalid } from '@sveltejs/kit';
import { form, query } from '$app/server';
import { ContentError } from '../core/content.js';
import { editPageSchema, pageIdSchema, pageSettingsSchema } from '../core/page-settings.js';
import { getServices } from '../server/context.js';
import { requireAdmin } from '../server/guard.js';
import { PathTakenError } from '../server/services/pages.js';

/** Every page, drafts included. */
export const listPages = query(async () => {
	await requireAdmin();
	return (await getServices()).pages.list();
});

export const createPage = form(pageSettingsSchema, async (settings, issue) => {
	await requireAdmin();
	const { pages } = await getServices();

	await orInvalid(pages.create(settings), issue.path);
	await listPages().refresh();
});

export const editPage = form(editPageSchema, async ({ id, ...settings }, issue) => {
	await requireAdmin();
	const { pages } = await getServices();

	await orInvalid(pages.updateSettings(id, settings), issue.path);
	await listPages().refresh();
});

export const deletePage = form(pageIdSchema, async ({ id }) => {
	await requireAdmin();
	await (await getServices()).pages.delete(id);
	await listPages().refresh();
});

export const publishPage = form(pageIdSchema, async ({ id }) => {
	await requireAdmin();
	await orInvalid((await getServices()).pages.publish(id));
	await listPages().refresh();
});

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
