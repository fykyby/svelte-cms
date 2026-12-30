import { error } from '@sveltejs/kit';
import * as v from 'valibot';
import { form, query } from '$app/server';
import { layoutNameSchema, saveLayoutSchema } from '../core/layout-draft.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireEditor } from '../server/guard.js';

/** Every layout in the config. */
export const listLayouts = query(async () => {
	await requireEditor();
	return (await getServices()).layouts.list();
});

/** A layout's draft, for the editor. */
export const getLayoutDraft = query(v.string(), async (name) => {
	await requireEditor();
	const layout = await (await getServices()).layouts.getDraft(name);

	if (!layout) error(404, 'Layout not found');
	return layout;
});

/** Saves the draft, mistakes included. The live site doesn't change. */
export const saveLayout = form(saveLayoutSchema, async ({ name, data }) => {
	await requireEditor();
	await orInvalid((await getServices()).layouts.saveDraft(name, data));
	await refreshLayout(name);
	return { name };
});

/** Puts the draft live on every page that uses the layout. Refused if any of its fields are wrong. */
export const publishLayout = form(layoutNameSchema, async ({ name }) => {
	await requireEditor();
	await orInvalid((await getServices()).layouts.publish(name));
	await refreshLayout(name);
	return { name };
});

async function refreshLayout(name: string): Promise<void> {
	await Promise.all([listLayouts().refresh(), getLayoutDraft(name).refresh()]);
}
