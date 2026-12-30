import { getRequestEvent, query } from '$app/server';
import { addressSchema } from '../core/pagination.js';
import { getServices, markNotFound } from '../server/context.js';
import { requireEditor } from '../server/guard.js';

/** What would be at a path if every draft on the site were published. Null if nothing would. */
export const getPreview = query(addressSchema, async ({ path, page: number, params }) => {
	await requireEditor();
	const preview = await (await getServices()).pages.getPreview(path, number, params);

	if (!preview && !getRequestEvent().isRemoteRequest) markNotFound();
	return preview ?? null;
});
