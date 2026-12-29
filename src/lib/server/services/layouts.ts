import { eq, sql } from 'drizzle-orm';
import type { CmsConfig } from '../../core/config.js';
import { ContentError, validateLayout } from '../../core/content.js';
import type { Database } from '../db/index.js';
import { layouts } from '../db/schema.js';

export type LayoutService = ReturnType<typeof createLayoutService>;

export function createLayoutService(db: Database, config: CmsConfig) {
	return {
		/** Replaces the draft of a layout's content. The live site doesn't change. */
		async saveDraft(name: string, data: Record<string, unknown>): Promise<void> {
			const draft = validateLayout(config, name, data);

			await db
				.insert(layouts)
				.values({ name, draft })
				.onConflictDoUpdate({ target: layouts.name, set: { draft, updatedAt: new Date() } });
		},

		/** Makes the draft live on every page that uses the layout. */
		async publish(name: string): Promise<void> {
			const updated = await db
				.update(layouts)
				.set({ published: sql`${layouts.draft}`, publishedAt: new Date() })
				.where(eq(layouts.name, name))
				.returning({ name: layouts.name });

			if (!updated.length) throw new ContentError(`The layout "${name}" has no saved content`);
		}
	};
}
