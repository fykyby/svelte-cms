import { query } from '$app/server';
import { can } from '../core/permissions.js';
import { getServices } from '../server/context.js';
import { requireEditor, seesItems } from '../server/guard.js';

/** How much content there is, what visitors don't see of it yet, and what was last changed. */
export const getContentOverview = query(async () => {
	const user = await requireEditor();
	return (await getServices()).dashboard.getOverview(seesItems(user), {
		privateFiles: can(user, 'private-media.view')
	});
});
