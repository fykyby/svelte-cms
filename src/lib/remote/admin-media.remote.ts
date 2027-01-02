import * as v from 'valibot';
import { form, query, requested } from '$app/server';
import { bulkSchema, idsSchema } from '../core/bulk.js';
import {
	listMediaSchema,
	mediaIdSchema,
	saveAltsSchema,
	setMediaAccessSchema,
	updateMediaSchema,
	uploadMediaSchema
} from '../core/media.js';
import { changeEach } from '../server/bulk.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireEditor } from '../server/guard.js';
import { MAX_REFRESHES } from '../server/pagination.js';
import { checkSeo } from './admin-seo.remote.js';
import { getSiteIcons } from './pages.remote.js';

export const listMedia = query(listMediaSchema, async (options) => {
	await requireEditor();
	return (await getServices()).media.list(options);
});

/** How many bytes a file can have, and whether visitors can log in to download it. The app decides. */
export const getUploadOptions = query(async () => {
	await requireEditor();
	const { media, visitors } = await getServices();
	return { limit: media.maxUploadBytes, hasVisitors: !!visitors.options };
});

/** A file, or null if it was deleted: blocks can still have its id. */
export const getMedia = query(v.string(), async (id) => {
	await requireEditor();
	const { media } = await getServices();
	return (v.is(mediaIdSchema, { id }) ? await media.get(id) : undefined) ?? null;
});

/** What has these files. */
export const getMediaUsage = query(idsSchema, async (ids) => {
	await requireEditor();
	return (await getServices()).media.findUsage(ids);
});

/*
 * Send these with `.updates(listMedia)`. Only the browser knows which search and page is open.
 */

export const uploadMedia = form(uploadMediaSchema, async ({ file, replaces, access }) => {
	await requireEditor();
	const { media } = await getServices();

	const id = await orInvalid(replaces ? media.replace(replaces, file) : media.upload(file, access));
	await Promise.all([
		requested(listMedia, MAX_REFRESHES).refreshAll(),
		getMedia(id).refresh(),
		// It can be the favicon.
		...(replaces ? [getSiteIcons().refresh()] : [])
	]);
	return { id };
});

/** Changes the alt texts of several images. Those that were deleted in the meantime are left out. */
export const saveAlts = form(saveAltsSchema, async ({ changes }) => {
	await requireEditor();
	const { media } = await getServices();
	for (const { id, alt, decorative } of changes) await media.setAlt(id, alt, decorative);
	await Promise.all([
		requested(listMedia, MAX_REFRESHES).refreshAll(),
		requested(checkSeo, MAX_REFRESHES).refreshAll(),
		...changes.map(({ id }) => getMedia(id).refresh())
	]);
	return { count: changes.length };
});

export const updateMedia = form(updateMediaSchema, async ({ id, ...values }) => {
	await requireEditor();
	await orInvalid((await getServices()).media.update(id, values));
	await Promise.all([requested(listMedia, MAX_REFRESHES).refreshAll(), getMedia(id).refresh()]);
	return { id };
});

export const deleteMedia = form(mediaIdSchema, async ({ id }) => {
	await requireEditor();
	await (await getServices()).media.delete(id);
	await Promise.all([
		requested(listMedia, MAX_REFRESHES).refreshAll(),
		getMedia(id).refresh(),
		getSiteIcons().refresh()
	]);
	return { id };
});

/*
 * The ones below change several files. Each says which of them were changed, and what is wrong with the
 * others.
 */

/** Changes who can open files. */
export const setMediaAccess = form(setMediaAccessSchema, async ({ ids, access }) => {
	await requireEditor();
	const { media } = await getServices();
	const result = await changeEach(ids, (id) => media.update(id, { access }));
	await refreshMedia(result.done);
	return result;
});

export const deleteMediaFiles = form(bulkSchema, async ({ ids }) => {
	await requireEditor();
	const { media } = await getServices();
	const result = await changeEach(ids, (id) => media.delete(id));
	await Promise.all([refreshMedia(result.done), getSiteIcons().refresh()]);
	return result;
});

async function refreshMedia(ids: string[]): Promise<void> {
	await Promise.all([
		requested(listMedia, MAX_REFRESHES).refreshAll(),
		...ids.map((id) => getMedia(id).refresh())
	]);
}
