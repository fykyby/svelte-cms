import { error } from '@sveltejs/kit';
import * as v from 'valibot';
import { form, query, requested } from '$app/server';
import { listSchema } from '../core/pagination.js';
import {
	createSharedBlockSchema,
	renameSharedBlockSchema,
	saveSharedBlockSchema,
	sharedBlockIdSchema
} from '../core/shared-blocks.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireAdmin } from '../server/guard.js';
import { MAX_REFRESHES } from '../server/pagination.js';

export const listSharedBlocks = query(listSchema, async (options) => {
	await requireAdmin();
	return (await getServices()).sharedBlocks.list(options);
});

/** A shared block's draft, for the editor. */
export const getSharedBlockDraft = query(v.string(), async (id) => {
	await requireAdmin();
	const { sharedBlocks } = await getServices();
	const block = v.is(sharedBlockIdSchema, { id }) ? await sharedBlocks.getDraft(id) : undefined;

	if (!block) error(404, 'Shared block not found');
	return block;
});

/** The content to copy when a page gets a block of its own instead. */
export const getSharedContent = query(sharedBlockIdSchema, async ({ id }) => {
	await requireAdmin();
	const content = await (await getServices()).sharedBlocks.getContent(id);

	if (!content) error(404, 'Shared block not found');
	return content;
});

/*
 * Send the forms that can be used next to a list with `.updates(listSharedBlocks)`. Only the browser
 * knows which search and page of it is open.
 */

/** Creates a shared block, empty or with the content of a block on a page. */
export const createSharedBlock = form(createSharedBlockSchema, async (input, issue) => {
	await requireAdmin();
	const { sharedBlocks } = await getServices();

	const block = await orInvalid(sharedBlocks.create(input), issue.name);
	await requested(listSharedBlocks, MAX_REFRESHES).refreshAll();
	return block;
});

export const renameSharedBlock = form(renameSharedBlockSchema, async ({ id, name }, issue) => {
	await requireAdmin();
	await orInvalid((await getServices()).sharedBlocks.rename(id, name), issue.name);
	await refreshSharedBlock(id);
	return { id };
});

/** Saves the draft, mistakes included. The live site doesn't change. */
export const saveSharedBlock = form(saveSharedBlockSchema, async ({ id, data }) => {
	await requireAdmin();
	await orInvalid((await getServices()).sharedBlocks.saveDraft(id, data));
	await refreshSharedBlock(id);
	return { id };
});

/** Puts the draft live on every page that has the block. Refused if any of its fields are wrong. */
export const publishSharedBlock = form(sharedBlockIdSchema, async ({ id }) => {
	await requireAdmin();
	await orInvalid((await getServices()).sharedBlocks.publish(id));
	await refreshSharedBlock(id);
	return { id };
});

/** Refused while a page still has the block. */
export const deleteSharedBlock = form(sharedBlockIdSchema, async ({ id }) => {
	await requireAdmin();
	await orInvalid((await getServices()).sharedBlocks.delete(id));
	await requested(listSharedBlocks, MAX_REFRESHES).refreshAll();
	return { id };
});

async function refreshSharedBlock(id: string): Promise<void> {
	await Promise.all([
		requested(listSharedBlocks, MAX_REFRESHES).refreshAll(),
		getSharedBlockDraft(id).refresh()
	]);
}
