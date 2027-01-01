import { query } from '$app/server';
import { getServices } from '../server/context.js';
import { requireEditor } from '../server/guard.js';

/** How much content there is, what visitors don't see of it yet, and what was last changed. */
export const getContentOverview = query(async () => {
	await requireEditor();
	return (await getServices()).dashboard.getOverview();
});
