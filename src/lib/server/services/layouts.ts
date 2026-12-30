import { eq, sql } from 'drizzle-orm';
import { findLayout, type CmsConfig } from '../../core/config.js';
import { ContentError, readDraftLayout, validateLayout } from '../../core/content.js';
import type { LayoutDraft, LayoutSummary } from '../../core/layout-draft.js';
import type { PageStatus } from '../../core/page-settings.js';
import type { Database } from '../db/index.js';
import { layouts, pages } from '../db/schema.js';
import { findPreviewWith } from './preview-targets.js';

export type LayoutService = ReturnType<typeof createLayoutService>;

const status = sql<PageStatus>`case
	when ${layouts.published} is null then 'draft'
	when ${layouts.published} = ${layouts.draft} then 'published'
	else 'changed'
end`;

export function createLayoutService(db: Database, config: CmsConfig) {
	return {
		/** Every layout in the config, whether it has content yet or not. */
		async list(): Promise<LayoutSummary[]> {
			const rows = await db.select({ name: layouts.name, status }).from(layouts);
			const saved = new Map(rows.map((row) => [row.name, row.status]));

			return config.layouts.map(({ definition: { name, label } }) => ({
				name,
				label,
				status: saved.get(name) ?? 'empty'
			}));
		},

		/** A layout's draft, to edit it. Undefined if the layout isn't in the config. */
		async getDraft(name: string): Promise<LayoutDraft | undefined> {
			const definition = findLayout(config, name)?.definition;
			if (!definition) return;

			const [row] = await db
				.select({ status, draft: layouts.draft })
				.from(layouts)
				.where(eq(layouts.name, name));

			return {
				name,
				label: definition.label,
				status: row?.status ?? 'empty',
				data: row?.draft.data ?? {},
				preview: await findPreviewWith(
					db,
					config,
					sql`${pages.draft} ->> 'layout' = ${name}`,
					'No page uses this layout yet'
				)
			};
		},

		/** Replaces the draft of a layout's content, mistakes included. The live site doesn't change. */
		async saveDraft(name: string, data: Record<string, unknown>): Promise<void> {
			const draft = readDraftLayout(config, name, data);

			await db
				.insert(layouts)
				.values({ name, draft })
				.onConflictDoUpdate({ target: layouts.name, set: { draft, updatedAt: new Date() } });
		},

		/** Makes the draft live on every page that uses the layout, if nothing in it is wrong. */
		async publish(name: string): Promise<void> {
			await db.transaction(async (tx) => {
				const [layout] = await tx
					.select({ draft: layouts.draft })
					.from(layouts)
					.where(eq(layouts.name, name))
					.for('update');
				if (!layout) throw new ContentError(`The layout "${name}" has no saved content`);

				const draft = validateLayout(config, name, layout.draft);
				await tx
					.update(layouts)
					.set({ draft, published: draft, publishedAt: new Date() })
					.where(eq(layouts.name, name));
			});
		}
	};
}
