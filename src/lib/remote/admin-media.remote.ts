import * as v from 'valibot';
import { form, query, requested } from '$app/server';
import {
	listMediaSchema,
	mediaIdSchema,
	updateMediaSchema,
	uploadMediaSchema
} from '../core/media.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireAdmin } from '../server/guard.js';

/** More lists than this are never open at once. */
const MAX_REFRESHES = 5;

export const listMedia = query(listMediaSchema, async (options) => {
	await requireAdmin();
	return (await getServices()).media.list(options);
});

/** A file, or null if it was deleted: blocks can still have its id. */
export const getMedia = query(v.string(), async (id) => {
	await requireAdmin();
	const { media } = await getServices();
	return (v.is(mediaIdSchema, { id }) ? await media.get(id) : undefined) ?? null;
});

export const getMediaUsage = query(mediaIdSchema.entries.id, async (id) => {
	await requireAdmin();
	return (await getServices()).media.findUsage(id);
});

/*
 * Send these with `.updates(listMedia)`. Only the browser knows which search is on the screen.
 */

export const uploadMedia = form(uploadMediaSchema, async ({ file, replaces }) => {
	await requireAdmin();
	const { media } = await getServices();

	const bytes = new Uint8Array(await file.arrayBuffer());
	const upload = { name: file.name, type: file.type, bytes };
	const id = await orInvalid(replaces ? media.replace(replaces, upload) : media.upload(upload));
	await Promise.all([requested(listMedia, MAX_REFRESHES).refreshAll(), getMedia(id).refresh()]);
	return { id };
});

export const updateMedia = form(updateMediaSchema, async ({ id, ...values }) => {
	await requireAdmin();
	await orInvalid((await getServices()).media.update(id, values));
	await Promise.all([requested(listMedia, MAX_REFRESHES).refreshAll(), getMedia(id).refresh()]);
	return { id };
});

export const deleteMedia = form(mediaIdSchema, async ({ id }) => {
	await requireAdmin();
	await (await getServices()).media.delete(id);
	await Promise.all([requested(listMedia, MAX_REFRESHES).refreshAll(), getMedia(id).refresh()]);
	return { id };
});
