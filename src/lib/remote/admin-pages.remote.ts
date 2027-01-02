import { error } from '@sveltejs/kit';
import * as v from 'valibot';
import { form, query, requested } from '$app/server';
import { m } from '../paraglide/messages.js';
import { bulkSchema, idsSchema } from '../core/bulk.js';
import { listPagesSchema } from '../core/page-lists.js';
import { discardPageDraftSchema, publishPageSchema, savePageSchema } from '../core/page-draft.js';
import {
	createPageSchema,
	duplicatePageSchema,
	editPageSchema,
	pageIdSchema,
	savePageHeadsSchema
} from '../core/page-settings.js';
import type { AdminUser } from '../core/users.js';
import { can } from '../core/permissions.js';
import { changeEach } from '../server/bulk.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireEditor, requirePermission, seesItems } from '../server/guard.js';
import { MAX_REFRESHES } from '../server/pagination.js';
import { checkSeo } from './admin-seo.remote.js';

/** Pages, drafts included. */
export const listPages = query(listPagesSchema, async (options) => {
	await requireEditor();
	return (await getServices()).pages.list(options);
});

/** A page's draft, for the editor. */
export const getPageDraft = query(v.string(), async (id) => {
	await requireEditor();
	const { pages } = await getServices();
	const page = v.is(pageIdSchema, { id }) ? await pages.getDraft(id) : undefined;

	if (!page) error(404, m.page_not_found());
	return page;
});

/** The titles and descriptions of some drafts, to change them together. */
export const getPageHeads = query(idsSchema, async (ids) => {
	await requireEditor();
	return (await getServices()).pages.getHeads(ids);
});

/** What links to these pages. */
export const getPageUsage = query(idsSchema, async (ids) => {
	const user = await requireEditor();
	return (await getServices()).pages.findUsage(ids, seesItems(user));
});

/*
 * Every form returns something, like the page's id. `submit()` also counts a redirect to the login page as a success,
 * so the admin panel must check that there is a `result` before it says that something was saved.
 *
 * Send those that can be used next to the list with `.updates(listPages)`. Only the browser knows
 * which search and page of it is open.
 */

export const createPage = form(createPageSchema, async (settings, issue) => {
	await requirePermission('pages.edit');
	const { pages } = await getServices();

	return { id: await orInvalid(pages.create(settings), issue.path) };
});

/** Creates a draft with the blocks of another page. */
export const duplicatePage = form(duplicatePageSchema, async ({ id, ...settings }, issue) => {
	await requirePermission('pages.edit');
	const { pages } = await getServices();

	return { id: await orInvalid(pages.duplicate(id, settings), issue.path) };
});

export const editPage = form(editPageSchema, async ({ id, ...settings }, issue) => {
	const user = await requirePermission('pages.edit');
	const { pages } = await getServices();

	await orInvalid(
		pages.updateSettings(id, settings, { onlyDrafts: !can(user, 'pages.publish') }),
		issue.path
	);
	await refreshPage(id);
	return { id, path: settings.path };
});

/**
 * Saves the draft's blocks, mistakes included. The live page doesn't change. If someone else saved
 * some in the meantime, nothing is saved, and it returns the `newer` ones.
 */
export const savePage = form(savePageSchema, async ({ id, blocks, revision }) => {
	const user = await requirePermission('pages.edit');
	const { pages } = await getServices();

	const result = await orInvalid(pages.saveBlocks(id, blocks, revision, user.id));
	await refreshPage(id);
	return result;
});

/** Returns `gone`, like `unpublishPage`. */
export const deletePage = form(pageIdSchema, async ({ id }) => {
	await requirePermission('pages.delete');
	const { pages, redirects } = await getServices();
	const path = await orInvalid(pages.delete(id));
	await requested(listPages, MAX_REFRESHES).refreshAll();
	return { id, gone: await redirects.findGone(path) };
});

/** Puts the draft live. Refused if any of its fields are wrong. Returns `newer` ones, like `savePage`. */
export const publishPage = form(publishPageSchema, async ({ id, revision }) => {
	const user = await requirePermission('pages.publish');
	const result = await orInvalid(
		(await getServices()).pages.publish(id, revision, publishOptions(user))
	);
	await refreshPage(id);
	return result;
});

/** Makes the draft what is live again. If someone else saved another one, it returns that, like `savePage`. */
export const discardPageDraft = form(discardPageDraftSchema, async ({ id, revision }) => {
	const user = await requirePermission('pages.edit');
	const result = await orInvalid((await getServices()).pages.discardDraft(id, revision, user.id));
	await refreshPage(id);
	return result;
});

/** Takes the page offline. Its draft stays. `gone` is its path, if a redirect would help there. */
export const unpublishPage = form(pageIdSchema, async ({ id }) => {
	await requirePermission('pages.publish');
	const { pages, redirects } = await getServices();
	const path = await orInvalid(pages.unpublish(id));
	await refreshPage(id);
	return { id, gone: await redirects.findGone(path) };
});

/*
 * The ones below change several pages. Each says which of them were changed, and what is wrong with the
 * others.
 */

/** Puts the drafts live. */
export const publishPages = form(bulkSchema, async ({ ids }) => {
	const user = await requirePermission('pages.publish');
	const { pages } = await getServices();
	const result = await changeEach(ids, (id) => pages.publish(id, undefined, publishOptions(user)));
	await refreshPage(...result.done);
	return result;
});

/** Takes pages offline. Their drafts stay. */
export const unpublishPages = form(bulkSchema, async ({ ids }) => {
	await requirePermission('pages.publish');
	const { pages } = await getServices();
	const result = await changeEach(ids, (id) => pages.unpublish(id));
	await refreshPage(...result.done);
	return result;
});

/** Lets search engines list the pages, once their drafts are published. */
export const showPages = form(bulkSchema, async ({ ids }) => setIndex(ids, true));

/** Hides the pages from search engines, once their drafts are published. */
export const hidePages = form(bulkSchema, async ({ ids }) => setIndex(ids, false));

/** Changes titles and descriptions. */
export const savePageHeads = form(savePageHeadsSchema, async ({ changes, live }) => {
	await requirePermission('pages.edit');
	if (live) await requirePermission('pages.publish');
	const { pages } = await getServices();
	const heads = new Map(changes.map((change) => [change.id, change]));
	const result = await changeEach([...heads.keys()], async (id) => {
		const head = heads.get(id);
		if (head) await pages.setHead(id, head, live);
	});
	await Promise.all([refreshPage(...result.done), requested(checkSeo, MAX_REFRESHES).refreshAll()]);
	return result;
});

export const deletePages = form(bulkSchema, async ({ ids }) => {
	await requirePermission('pages.delete');
	const { pages } = await getServices();
	const result = await changeEach(ids, (id) => pages.delete(id));
	await requested(listPages, MAX_REFRESHES).refreshAll();
	return result;
});

/** A page takes its new shared blocks live with it, if the role allows that. */
const publishOptions = (user: AdminUser) => ({ withShared: can(user, 'shared-blocks.publish') });

async function setIndex(ids: string[], index: boolean) {
	await requirePermission('pages.edit');
	const { pages } = await getServices();
	const result = await changeEach(ids, (id) => pages.setIndex(id, index));
	await refreshPage(...result.done);
	return result;
}

async function refreshPage(...ids: string[]): Promise<void> {
	await Promise.all([
		requested(listPages, MAX_REFRESHES).refreshAll(),
		...ids.map((id) => getPageDraft(id).refresh())
	]);
}
