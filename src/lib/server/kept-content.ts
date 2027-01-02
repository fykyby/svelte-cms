import { dev } from '$app/env';
import { getRequestEvent } from '$app/server';
import { getServices } from './context.js';

/**
 * The content of a page as the server remembers it, or as `make` loads it. It has to be the same for
 * everyone, as all visitors get it: check what they can see after this. `canKeep` can refuse some.
 */
export async function keepPageContent<T>(
	key: string,
	make: () => Promise<T>,
	canKeep: (content: T) => boolean
): Promise<T> {
	// While developing, changes to the fields have to show at once.
	if (dev) return make();
	const { pageCache } = await getServices();
	return pageCache.rememberPage(getRequestEvent().request, key, make, canKeep);
}

/** Like `keepPageContent`, for something small that there is only one of, such as the icons. */
export async function keepSiteContent<T>(key: string, make: () => Promise<T>): Promise<T> {
	if (dev) return make();
	const { pageCache } = await getServices();
	return pageCache.rememberSite(getRequestEvent().request, key, make);
}
