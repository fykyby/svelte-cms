import { command } from '$app/server';
import { watchDraftSchema } from '../core/presence.js';
import { getServices } from '../server/context.js';
import { findEditor } from '../server/guard.js';

/*
 * The browser calls these by itself every few seconds. They are commands, as those are never cached
 * and don't lead anywhere: someone whose session has ended must not lose what they are typing.
 */

/** Says that an editor is open, and returns what others do with its draft. */
export const watchDraft = command(watchDraftSchema, async (tab) => {
	const { id } = await findEditor();
	return (await getServices()).activity.watch(tab, id);
});

/** Another one than before means that previews may have changed. */
export const getSiteVersion = command(async () => {
	await findEditor();
	return (await getServices()).activity.getSiteVersion();
});
