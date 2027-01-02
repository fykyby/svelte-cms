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
import { can } from '../core/permissions.js';
import type { AdminUser } from '../core/users.js';
import { changeEach } from '../server/bulk.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireEditor, requireMedia, requirePermission, seesItems } from '../server/guard.js';
import { MAX_REFRESHES } from '../server/pagination.js';
import { checkSeo } from './admin-seo.remote.js';
import { getSiteIcons } from './pages.remote.js';

export const listMedia = query(listMediaSchema, async (options) => {
	const user = await requireEditor();
	const usableOnly = options.usableOnly || !can(user, 'private-media.view');
	return (await getServices()).media.list({ ...options, usableOnly });
});

/** How many bytes a file can have, and whether visitors can log in to download it. The app decides. */
export const getUploadOptions = query(async () => {
	await requireEditor();
	const { media, visitors } = await getServices();
	return { limit: media.maxUploadBytes, hasVisitors: !!visitors.options };
});

/**
 * A file, or null if it was deleted: blocks can still have its id. Also null for a private one that the
 * role doesn't let someone see, which `isHiddenMedia` tells apart.
 */
export const getMedia = query(v.string(), async (id) => {
	const user = await requireEditor();
	if (await isHidden(user, id)) return null;
	const { media } = await getServices();
	return (v.is(mediaIdSchema, { id }) ? await media.get(id) : undefined) ?? null;
});

/** Whether there is a file that the role doesn't let someone see. */
export const isHiddenMedia = query(v.string(), async (id) => isHidden(await requireEditor(), id));

async function isHidden(user: AdminUser, id: string): Promise<boolean> {
	if (can(user, 'private-media.view') || !v.is(mediaIdSchema, { id })) return false;
	return (await getServices()).media.hasPrivate([id]);
}

/** What has these files. */
export const getMediaUsage = query(idsSchema, async (ids) => {
	const user = await requireMedia(ids);
	return (await getServices()).media.findUsage(ids, seesItems(user));
});

/*
 * Send these with `.updates(listMedia)`. Only the browser knows which search and page is open.
 */

export const uploadMedia = form(uploadMediaSchema, async ({ file, replaces, access }) => {
	if (replaces) await requireMedia([replaces], 'media.publish');
	else {
		await requirePermission('media.edit');
		if (access === 'private') await requirePermission('private-media.view');
	}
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
	await requireMedia(
		changes.map(({ id }) => id),
		'media.edit'
	);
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
	await requireMedia([id], 'media.edit');
	const { media } = await getServices();
	// Who can open a file changes at once, also where it is used.
	if (values.access && values.access !== (await media.get(id))?.access) {
		await requirePermission('media.publish');
		if (values.access === 'private') await requirePermission('private-media.view');
	}
	await orInvalid(media.update(id, values));
	await Promise.all([requested(listMedia, MAX_REFRESHES).refreshAll(), getMedia(id).refresh()]);
	return { id };
});

export const deleteMedia = form(mediaIdSchema, async ({ id }) => {
	await requireMedia([id], 'media.delete');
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
	await requireMedia(ids, 'media.publish');
	if (access === 'private') await requirePermission('private-media.view');
	const { media } = await getServices();
	const result = await changeEach(ids, (id) => media.update(id, { access }));
	await refreshMedia(result.done);
	return result;
});

export const deleteMediaFiles = form(bulkSchema, async ({ ids }) => {
	await requireMedia(ids, 'media.delete');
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
