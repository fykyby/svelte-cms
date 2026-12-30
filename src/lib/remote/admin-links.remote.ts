import { query } from '$app/server';
import { targetLinkSchema } from '../core/links.js';
import { getServices } from '../server/context.js';
import { requireEditor } from '../server/guard.js';

/**
 * The page or item that a link leads to, or null if it was deleted. Those that are needed at the same
 * time are loaded together.
 */
export const getLinkTarget = query.batch(targetLinkSchema, async (links) => {
	await requireEditor();
	const targets = await (await getServices()).links.getTargets(links);
	return (link) => targets.get(link) ?? null;
});
