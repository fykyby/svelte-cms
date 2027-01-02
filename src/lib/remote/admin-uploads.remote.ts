import { form, query, requested } from '$app/server';
import { bulkSchema } from '../core/bulk.js';
import { listUploadsSchema } from '../core/uploads.js';
import { can } from '../core/permissions.js';
import { changeEach } from '../server/bulk.js';
import { getServices } from '../server/context.js';
import { requireEditor, requirePermission, seesItems } from '../server/guard.js';
import { MAX_REFRESHES } from '../server/pagination.js';

/** Whether the admin needs the list, and the role lets someone see it: visitors can have accounts, or have uploaded something. */
export const hasUploads = query(async () => {
	if (!can(await requireEditor(), 'uploads.view')) return false;
	const { uploads, visitors } = await getServices();
	return !!visitors.options || uploads.exist();
});

/** What visitors uploaded. */
export const listUploads = query(listUploadsSchema, async (options) => {
	const user = await requirePermission('uploads.view');
	return (await getServices()).uploads.list(options, seesItems(user));
});

/** Says which files were deleted, and what still has the others. Send it with `.updates(listUploads)`. */
export const deleteUploads = form(bulkSchema, async ({ ids }) => {
	const user = await requirePermission('uploads.delete');
	const { uploads } = await getServices();
	const result = await changeEach(ids, (id) => uploads.delete(id, seesItems(user)));
	await requested(listUploads, MAX_REFRESHES).refreshAll();
	return result;
});
