import { sql } from 'drizzle-orm';
import type { PageCacheInfo, PageCacheSettings } from '../../core/page-cache.js';
import type { Database } from '../db/index.js';
import { liveVersion, siteSettings } from '../db/schema.js';
import { readBytes } from '../media/upload-limit.js';
import { createPageMemory } from '../page-memory.js';

export interface PageCacheOptions {
	/** How much memory the pages can use: bytes, or text like `50M`, which is the default. */
	maxMemory?: string | number;
}

export type PageCacheService = ReturnType<typeof createPageCacheService>;

/** Keeps finished pages in the memory of this server, if the app and the site settings allow it. */
export function createPageCacheService(db: Database, options: boolean | PageCacheOptions = false) {
	const isAvailable = options !== false;
	const { maxMemory = '50M' } = typeof options === 'object' ? options : {};
	const maxBytes = readBytes(maxMemory);
	if (!maxBytes) {
		throw new Error(
			`createCms: the \`maxMemory\` of \`pageCache\` is "${maxMemory}". Use a size such as "50M"`
		);
	}
	const memory = createPageMemory(maxBytes);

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

	return {
		/** Whether the app allows it. */
		isAvailable,
		memory,

		/** The version of everything that is live, or undefined while nothing should be kept. */
		async getState(): Promise<{ version: number; maxAge: number } | undefined> {
			if (!isAvailable) return;
			const [state] = await stateQuery.execute();
			if (!state?.enabled) {
				memory.clear();
				return;
			}
			return { version: state.version, maxAge: state.seconds * 1000 };
		},

		/** What this server keeps now. Others have memory of their own. */
		async getInfo(): Promise<PageCacheInfo> {
			const state = await this.getState();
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
