import { deserialize, serialize } from 'node:v8';
import { sql } from 'drizzle-orm';
import type { PageCacheInfo, PageCacheSettings } from '../../core/page-cache.js';
import type { Database } from '../db/index.js';
import { liveVersion, siteSettings } from '../db/schema.js';
import { readBytes } from '../media/upload-limit.js';
import { createPageMemory, type PageMemory } from '../page-memory.js';

export interface PageCacheOptions {
	/** How much memory the pages can use: bytes, or text like `50M`, which is the default. */
	maxMemory?: string | number;
}

/** What visitors see now, and how old it can be at most, in milliseconds. */
interface CacheState {
	version: number;
	maxAge: number;
}

/** More than enough for the few things that every page needs. */
const SITE_BYTES = 1024 ** 2;

export type PageCacheService = ReturnType<typeof createPageCacheService>;

/**
 * Keeps the content of pages in the memory of this server, unless the app or the site settings turn
 * that off. Finished pages and answers are in the same memory, if the app allows that
 * (`cached-pages.ts`).
 */
export function createPageCacheService(db: Database, options?: boolean | PageCacheOptions) {
	const isAvailable = options !== false;
	const { maxMemory = '50M' } = typeof options === 'object' ? options : {};
	const maxBytes = readBytes(maxMemory);
	if (!maxBytes) {
		throw new Error(
			`createCms: the \`maxMemory\` of \`pageCache\` is "${maxMemory}". Use a size such as "50M"`
		);
	}
	const memory = createPageMemory(maxBytes);
	/** Apart from the pages, so that admins only see how much these need. */
	const siteMemory = createPageMemory(SITE_BYTES);
	/** What requests have read already. */
	const states = new WeakMap<Request, Promise<CacheState | undefined>>();

	// Every visit asks for this, so it is only put together once.
	const stateQuery = db
		.select({
			version: liveVersion.version,
			enabled: sql<boolean>`coalesce(${siteSettings.cachePages}, true)`,
			seconds: sql<number>`coalesce(${siteSettings.cacheSeconds}, 60)`
		})
		.from(liveVersion)
		.leftJoin(siteSettings, sql`true`)
		.prepare('cms_live_version');

	async function readState(): Promise<CacheState | undefined> {
		if (!isAvailable) return;
		const [state] = await stateQuery.execute();
		if (!state?.enabled) {
			memory.clear();
			siteMemory.clear();
			return;
		}
		return { version: state.version, maxAge: state.seconds * 1000 };
	}

	/**
	 * The version of everything that is live, or undefined while nothing should be kept. It is read once
	 * for a request that only reads. Others can change what is live, and then show it.
	 */
	function getState(request?: Request): Promise<CacheState | undefined> {
		if (request?.method !== 'GET') return readState();
		let state = states.get(request);
		if (!state) {
			state = readState();
			states.set(request, state);
		}
		return state;
	}

	async function remember<T>(
		from: PageMemory,
		request: Request,
		key: string,
		make: () => Promise<T>,
		canKeep: (value: T) => boolean
	): Promise<T> {
		// If the database fails, `make` says what is wrong.
		const state = await getState(request).catch(() => undefined);
		if (!state) return make();

		const kept = from.find(key, state.version, state.maxAge);
		// A copy for each visitor, as components could change what they get.
		if (kept) return deserialize(kept.body) as T;

		const value = await make();
		if (canKeep(value)) {
			from.keep(key, state.version, { body: new Uint8Array(serialize(value)), headers: [] });
		}
		return value;
	}

	return {
		/** Whether the app allows it. */
		isAvailable,
		memory,
		getState,

		/** The content of a page, from memory or from `make`. Its key must not look like an address. */
		rememberPage: <T>(
			request: Request,
			key: string,
			make: () => Promise<T>,
			canKeep: (content: T) => boolean
		): Promise<T> => remember(memory, request, key, make, canKeep),

		/** The same for something small that there is only one of. */
		rememberSite: <T>(request: Request, key: string, make: () => Promise<T>): Promise<T> =>
			remember(siteMemory, request, key, make, () => true),

		/** What this server keeps now. Others have memory of their own. */
		async getInfo(): Promise<PageCacheInfo> {
			const state = await getState();
			return { ...(state ? memory.getInfo(state.version) : { entries: 0, bytes: 0 }), maxBytes };
		},

		async save({ enabled, seconds }: PageCacheSettings): Promise<void> {
			const values = { cachePages: enabled, cacheSeconds: seconds };
			await db
				.insert(siteSettings)
				.values(values)
				.onConflictDoUpdate({ target: siteSettings.id, set: values });
		},

		/** Throws out every page, on all servers. */
		async clear(): Promise<void> {
			await db.update(liveVersion).set({ version: sql`${liveVersion.version} + 1` });
		}
	};
}
