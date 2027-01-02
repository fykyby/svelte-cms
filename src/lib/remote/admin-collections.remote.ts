import { error } from '@sveltejs/kit';
import * as v from 'valibot';
import { form, query, requested } from '$app/server';
import { m } from '../paraglide/messages.js';
import { bulkSchema, idsSchema } from '../core/bulk.js';
import {
	createItemSchema,
	discardItemDraftSchema,
	duplicateItemSchema,
	itemIdSchema,
	listItemsSchema,
	moveItemSchema,
	publishItemSchema,
	redirectMovedItemSchema,
	relateItemsSchema,
	saveItemSchema
} from '../core/collections.js';
import { canUseItems } from '../core/permissions.js';
import { changeEach } from '../server/bulk.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import {
	requireCollection,
	requireEditor,
	requireItems,
	requirePermission,
	seesItems
} from '../server/guard.js';
import { MAX_REFRESHES } from '../server/pagination.js';

export const listCollections = query(async () => {
	const user = await requireEditor();
	return (await getServices()).items.listCollections(seesItems(user));
});

/** Items of a collection, drafts included. */
export const listItems = query(listItemsSchema, async ({ collection, ...list }) => {
	await requireCollection(collection, 'view');
	// It names the items that have one already.
	if (list.takenFor) await requireCollection(list.takenFor.collection, 'view');
	return (await getServices()).items.list(collection, list);
});

/** An item's draft, for the editor. */
export const getItemDraft = query(v.string(), async (id) => {
	await requireEditor();
	const { items } = await getServices();
	const item = v.is(itemIdSchema, { id }) ? await items.getDraft(id) : undefined;

	if (!item) error(404, m.item_not_found());
	await requireCollection(item.collection, 'view');
	return item;
});

/**
 * An item that a relation points to, or null if it was deleted: others can still have its id. Those
 * that are needed at the same time are loaded together. Whoever can see an item can also see the titles
 * of those that it points to, so this asks for no other permission.
 */
export const getItemSummary = query.batch(itemIdSchema.entries.id, async (ids) => {
	await requireEditor();
	const summaries = await (await getServices()).items.getSummaries(ids);
	const byId = new Map(summaries.map((item) => [item.id, item]));
	return (id) => byId.get(id) ?? null;
});

/** What points to these items. */
export const getItemUsage = query(idsSchema, async (ids) => {
	const user = await requireItems(ids, 'view');
	return (await getServices()).items.findUsage(ids, seesItems(user));
});

/*
 * Send the forms that can be used next to a list with `.updates(listItems)`. Only the browser knows
 * which search and page of it is open.
 */

export const createItem = form(createItemSchema, async (input, issue) => {
	await requireCollection(input.collection, 'edit');
	const { items } = await getServices();

	return { id: await orInvalid(items.create(input), issue.slug) };
});

/** Creates a draft with the content of another item. */
export const duplicateItem = form(duplicateItemSchema, async ({ id, ...input }, issue) => {
	await requireItems([id], 'edit');
	const { items } = await getServices();

	return { id: await orInvalid(items.duplicate(id, input), issue.slug) };
});

/** Changes the slug. The item moves at once. */
export const moveItem = form(moveItemSchema, async ({ id, slug }, issue) => {
	const user = await requireItems([id], 'edit');
	const { items } = await getServices();
	const [collection] = await items.findGuarded([id]);
	const onlyDrafts = !!collection && !canUseItems(user, collection, 'publish');
	await orInvalid(items.move(id, slug, { onlyDrafts }), issue.slug);
	await refreshItem(id);
	return { id, slug };
});

/**
 * Saves the draft, mistakes included. The live site doesn't change. If someone else saved another one
 * in the meantime, nothing is saved, and it returns the `newer` one.
 */
export const saveItem = form(saveItemSchema, async ({ id, data, revision }) => {
	const user = await requireItems([id], 'edit');
	const result = await orInvalid(
		(await getServices()).items.saveDraft(id, data, revision, user.id)
	);
	await refreshItem(id);
	return result;
});

/** Puts the draft live. Refused if any of its fields are wrong. */
export const publishItem = form(publishItemSchema, async ({ id, revision }) => {
	await requireItems([id], 'publish');
	const result = await orInvalid((await getServices()).items.publish(id, revision));
	await refreshItem(id);
	return result;
});

/** Makes the draft what is live again. If someone else saved another one, it returns that, like `saveItem`. */
export const discardItemDraft = form(discardItemDraftSchema, async ({ id, revision }) => {
	const user = await requireItems([id], 'edit');
	const result = await orInvalid((await getServices()).items.discardDraft(id, revision, user.id));
	await refreshItem(id);
	return result;
});

/** Takes the item offline. Its draft stays. `gone` is its path, if a redirect would help there. */
export const unpublishItem = form(itemIdSchema, async ({ id }) => {
	await requireItems([id], 'publish');
	const { items, redirects } = await getServices();
	const path = await orInvalid(items.unpublish(id));
	await refreshItem(id);
	return { id, gone: await redirects.findGone(path) };
});

/** Changes which items of a collection point to one, such as the posts of a category. */
export const relateItems = form(relateItemsSchema, async (input) => {
	const user = await requireCollection(input.collection, 'edit');
	if (input.changes.live) await requireCollection(input.collection, 'publish');
	await orInvalid((await getServices()).items.relate(input, user.id));
	await requested(listItems, MAX_REFRESHES).refreshAll();
	return { id: input.id };
});

/** Returns `gone`, like `unpublishItem`. */
export const deleteItem = form(itemIdSchema, async ({ id }) => {
	await requireItems([id], 'delete');
	const { items, redirects } = await getServices();
	const path = await items.delete(id);
	await requested(listItems, MAX_REFRESHES).refreshAll();
	return { id, gone: await redirects.findGone(path) };
});

/** Redirects the path an item had before to the one it has now. */
export const redirectMovedItem = form(redirectMovedItemSchema, async ({ id, from }) => {
	await requirePermission('redirects.edit');
	await orInvalid((await getServices()).redirects.followItem(id, from));
	return { id };
});

/*
 * The ones below change several items. Each says which of them were changed, and what is wrong with the
 * others.
 */

/** Puts the drafts live. */
export const publishItems = form(bulkSchema, async ({ ids }) => {
	await requireItems(ids, 'publish');
	const { items } = await getServices();
	const result = await changeEach(ids, (id) => items.publish(id));
	await refreshItem(...result.done);
	return result;
});

/** Takes items offline. Their drafts stay. */
export const unpublishItems = form(bulkSchema, async ({ ids }) => {
	await requireItems(ids, 'publish');
	const { items } = await getServices();
	const result = await changeEach(ids, (id) => items.unpublish(id));
	await refreshItem(...result.done);
	return result;
});

export const deleteItems = form(bulkSchema, async ({ ids }) => {
	await requireItems(ids, 'delete');
	const { items } = await getServices();
	const result = await changeEach(ids, (id) => items.delete(id));
	await requested(listItems, MAX_REFRESHES).refreshAll();
	return result;
});

async function refreshItem(...ids: string[]): Promise<void> {
	await Promise.all([
		requested(listItems, MAX_REFRESHES).refreshAll(),
		...ids.map((id) => getItemDraft(id).refresh())
	]);
}
