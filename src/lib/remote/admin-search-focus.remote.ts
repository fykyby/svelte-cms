import { form, query } from '$app/server';
import { focusTargetSchema, saveFocusSchema } from '../core/search-focus.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireItems, requirePermission } from '../server/guard.js';

/** What a page or an item should be found for. */
export const getSearchFocus = query(focusTargetSchema, async (target) => {
	await requirePermission('seo-check.view');
	return (await getServices()).searchFocus.get(target);
});

/** Works at once, as visitors never see it. */
export const saveSearchFocus = form(saveFocusSchema, async ({ kind, id, ...focus }) => {
	await requirePermission('seo-check.view');
	await (kind === 'page' ? requirePermission('pages.edit') : requireItems([id], 'edit'));
	const { searchFocus } = await getServices();
	await orInvalid(searchFocus.save({ kind, id }, focus));
	await getSearchFocus({ kind, id }).refresh();
	return { id };
});
