import { error } from '@sveltejs/kit';
import * as v from 'valibot';
import { form, query, requested } from '$app/server';
import { m } from '../paraglide/messages.js';
import { bulkSchema } from '../core/bulk.js';
import { listSchema } from '../core/pagination.js';
import {
	createSharedBlockSchema,
	discardSharedBlockDraftSchema,
	duplicateSharedBlockSchema,
	publishSharedBlockSchema,
	renameSharedBlockSchema,
	saveSharedBlockSchema,
	sharedBlockIdSchema
} from '../core/shared-blocks.js';
import { changeEach } from '../server/bulk.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireEditor, requirePermission } from '../server/guard.js';
import { MAX_REFRESHES } from '../server/pagination.js';

export const listSharedBlocks = query(listSchema, async (options) => {
	await requireEditor();
	return (await getServices()).sharedBlocks.list(options);
});

/** A shared block's draft, for the editor. */
export const getSharedBlockDraft = query(v.string(), async (id) => {
	await requireEditor();
	const { sharedBlocks } = await getServices();
	const block = v.is(sharedBlockIdSchema, { id }) ? await sharedBlocks.getDraft(id) : undefined;

	if (!block) error(404, m.shared_block_not_found());
	return block;
});

/** The content to copy when a page gets a block of its own instead. */
export const getSharedContent = query(sharedBlockIdSchema, async ({ id }) => {
	await requireEditor();
	const content = await (await getServices()).sharedBlocks.getContent(id);

	if (!content) error(404, m.shared_block_not_found());
	return content;
});

/*
 * Send the forms that can be used next to a list with `.updates(listSharedBlocks)`. Only the browser
 * knows which search and page of it is open.
 */

/** Creates a shared block, empty or with the content of a block on a page. */
export const createSharedBlock = form(createSharedBlockSchema, async (input, issue) => {
	await requirePermission('shared-blocks.edit');
	const { sharedBlocks } = await getServices();

	const block = await orInvalid(sharedBlocks.create(input), issue.name);
	await requested(listSharedBlocks, MAX_REFRESHES).refreshAll();
	return block;
});

/** Creates a shared block with the content of another one. No page has it yet. */
export const duplicateSharedBlock = form(
	duplicateSharedBlockSchema,
	async ({ id, name }, issue) => {
		await requirePermission('shared-blocks.edit');
		const { sharedBlocks } = await getServices();

		return { id: await orInvalid(sharedBlocks.duplicate(id, name), issue.name) };
	}
);

export const renameSharedBlock = form(renameSharedBlockSchema, async ({ id, name }, issue) => {
	await requirePermission('shared-blocks.edit');
	await orInvalid((await getServices()).sharedBlocks.rename(id, name), issue.name);
	await refreshSharedBlock(id);
	return { id };
});

/**
 * Saves the draft, mistakes included. The live site doesn't change. If someone else saved another one
 * in the meantime, nothing is saved, and it returns the `newer` one.
 */
export const saveSharedBlock = form(saveSharedBlockSchema, async ({ id, data, revision }) => {
	const user = await requirePermission('shared-blocks.edit');
	const result = await orInvalid(
		(await getServices()).sharedBlocks.saveDraft(id, data, revision, user.id)
	);
	await refreshSharedBlock(id);
	return result;
});

/** Puts the draft live on every page that has the block. Refused if any of its fields are wrong. */
export const publishSharedBlock = form(publishSharedBlockSchema, async ({ id, revision }) => {
	await requirePermission('shared-blocks.publish');
	const result = await orInvalid((await getServices()).sharedBlocks.publish(id, revision));
	await refreshSharedBlock(id);
	return result;
});

/** Makes the draft what is live again. If someone else saved another one, it returns that, like `saveSharedBlock`. */
export const discardSharedBlockDraft = form(
	discardSharedBlockDraftSchema,
	async ({ id, revision }) => {
		const user = await requirePermission('shared-blocks.edit');
		const result = await orInvalid(
			(await getServices()).sharedBlocks.discardDraft(id, revision, user.id)
		);
		await refreshSharedBlock(id);
		return result;
	}
);

/** Refused while a page still has the block. */
export const deleteSharedBlock = form(sharedBlockIdSchema, async ({ id }) => {
	await requirePermission('shared-blocks.delete');
	await orInvalid((await getServices()).sharedBlocks.delete(id));
	await requested(listSharedBlocks, MAX_REFRESHES).refreshAll();
	return { id };
});

/*
 * The ones below change several shared blocks. Each says which of them were changed, and what is wrong with the
 * others.
 */

/** Puts the drafts live on every page that has them. */
export const publishSharedBlocks = form(bulkSchema, async ({ ids }) => {
	await requirePermission('shared-blocks.publish');
	const { sharedBlocks } = await getServices();
	const result = await changeEach(ids, (id) => sharedBlocks.publish(id));
	await refreshSharedBlock(...result.done);
	return result;
});

/** Those that a page still has are refused. */
export const deleteSharedBlocks = form(bulkSchema, async ({ ids }) => {
	await requirePermission('shared-blocks.delete');
	const { sharedBlocks } = await getServices();
	const result = await changeEach(ids, (id) => sharedBlocks.delete(id));
	await requested(listSharedBlocks, MAX_REFRESHES).refreshAll();
	return result;
});

async function refreshSharedBlock(...ids: string[]): Promise<void> {
	await Promise.all([
		requested(listSharedBlocks, MAX_REFRESHES).refreshAll(),
		...ids.map((id) => getSharedBlockDraft(id).refresh())
	]);
}
