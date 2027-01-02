import { error } from '@sveltejs/kit';
import * as v from 'valibot';
import { form, query } from '$app/server';
import { m } from '../paraglide/messages.js';
import {
	discardLayoutDraftSchema,
	publishLayoutSchema,
	saveLayoutSchema
} from '../core/layout-draft.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireEditor, requirePermission } from '../server/guard.js';

/** Every layout in the config. */
export const listLayouts = query(async () => {
	await requireEditor();
	return (await getServices()).layouts.list();
});

/** A layout's draft, for the editor. */
export const getLayoutDraft = query(v.string(), async (name) => {
	await requireEditor();
	const layout = await (await getServices()).layouts.getDraft(name);

	if (!layout) error(404, m.layout_not_found());
	return layout;
});

/**
 * Saves the draft, mistakes included. The live site doesn't change. If someone else saved another one
 * in the meantime, nothing is saved, and it returns the `newer` one.
 */
export const saveLayout = form(saveLayoutSchema, async ({ name, data, revision }) => {
	const user = await requirePermission('layouts.edit');
	const result = await orInvalid(
		(await getServices()).layouts.saveDraft(name, data, revision, user.id)
	);
	await refreshLayout(name);
	return result;
});

/** Puts the draft live on every page that uses the layout. Refused if any of its fields are wrong. */
export const publishLayout = form(publishLayoutSchema, async ({ name, revision }) => {
	await requirePermission('layouts.publish');
	const result = await orInvalid((await getServices()).layouts.publish(name, revision));
	await refreshLayout(name);
	return result;
});

/** Makes the draft what is live again. If someone else saved another one, it returns that, like `saveLayout`. */
export const discardLayoutDraft = form(discardLayoutDraftSchema, async ({ name, revision }) => {
	const user = await requirePermission('layouts.edit');
	const result = await orInvalid(
		(await getServices()).layouts.discardDraft(name, revision, user.id)
	);
	await refreshLayout(name);
	return result;
});

async function refreshLayout(name: string): Promise<void> {
	await Promise.all([listLayouts().refresh(), getLayoutDraft(name).refresh()]);
}
