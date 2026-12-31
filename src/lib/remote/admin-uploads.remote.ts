import { form, query, requested } from '$app/server';
import { bulkSchema } from '../core/bulk.js';
import { listUploadsSchema } from '../core/uploads.js';
import { changeEach } from '../server/bulk.js';
import { getServices } from '../server/context.js';
import { requireEditor } from '../server/guard.js';
import { MAX_REFRESHES } from '../server/pagination.js';

/** Whether the admin needs the list: visitors can have accounts, or have uploaded something. */
export const hasUploads = query(async () => {
	await requireEditor();
	const { uploads, visitors } = await getServices();
	return !!visitors.options || uploads.exist();
});

/** What visitors uploaded. */
export const listUploads = query(listUploadsSchema, async (options) => {
	await requireEditor();
	return (await getServices()).uploads.list(options);
});

/** Says which files were deleted, and what still has the others. Send it with `.updates(listUploads)`. */
export const deleteUploads = form(bulkSchema, async ({ ids }) => {
	await requireEditor();
	const { uploads } = await getServices();
	const result = await changeEach(ids, (id) => uploads.delete(id));
	await requested(listUploads, MAX_REFRESHES).refreshAll();
	return result;
});
