import { eq, sql, type SQL } from 'drizzle-orm';
import { m } from '../../paraglide/messages.js';
import { getLabel } from '../../core/labels.js';
import { findLayout, type CmsConfig } from '../../core/config.js';
import {
	ContentError,
	readDraftLayout,
	validateLayout,
	type StoredLayout
} from '../../core/content.js';
import { findMediaIds } from '../../core/fields.js';
import type { LayoutDraft, LayoutSummary } from '../../core/layout-draft.js';
import { isSame } from '../../core/merge.js';
import type { PageStatus } from '../../core/page-settings.js';
import type { DraftResult } from '../../core/revisions.js';
import type { Database } from '../db/index.js';
import { layouts, pages } from '../db/schema.js';
import { notLive } from './errors.js';
import { findPreviewWith } from './preview-targets.js';
import { checkFiles } from './usable-files.js';

export type LayoutService = ReturnType<typeof createLayoutService>;

type LayoutResult = DraftResult<Record<string, unknown>>;
type LayoutChanges = Omit<Partial<typeof layouts.$inferInsert>, 'revision'> & { revision?: SQL };

const noContent = (name: string) => new ContentError(m.the_layout_has_no_saved_content({ name }));

/** For everything that changes the content of a draft. `by` is the id of the user. */
const revise = (by?: string) => ({ revision: sql`${layouts.revision} + 1`, revisedBy: by ?? null });

export const layoutStatus = sql<PageStatus>`case
	when ${layouts.published} is null then 'draft'
	when ${layouts.published} = ${layouts.draft} then 'published'
	else 'changed'
end`;

export function createLayoutService(db: Database, config: CmsConfig) {
	return {
		/** Every layout in the config, whether it has content yet or not. */
		async list(): Promise<LayoutSummary[]> {
			const rows = await db.select({ name: layouts.name, status: layoutStatus }).from(layouts);
			const saved = new Map(rows.map((row) => [row.name, row.status]));

			return config.layouts.map(({ definition }) => ({
				name: definition.name,
				label: getLabel(definition),
				status: saved.get(definition.name) ?? 'empty'
			}));
		},

		/** A layout's draft, to edit it. Undefined if the layout isn't in the config. */
		async getDraft(name: string): Promise<LayoutDraft | undefined> {
			const definition = findLayout(config, name)?.definition;
			if (!definition) return;

			const [row] = await db
				.select({ status: layoutStatus, draft: layouts.draft, revision: layouts.revision })
				.from(layouts)
				.where(eq(layouts.name, name));

			return {
				name,
				label: getLabel(definition),
				status: row?.status ?? 'empty',
				data: row?.draft.data ?? {},
				revision: row?.revision ?? 0,
				preview: await findPreviewWith(
					db,
					config,
					sql`${pages.draft} ->> 'layout' = ${name}`,
					m.no_page_uses_this_layout_yet()
				)
			};
		},

		/**
		 * Replaces the draft of a layout's content, mistakes included. The live site doesn't change.
		 * With a `revision`, only if no other was saved since.
		 */
		async saveDraft(
			name: string,
			data: Record<string, unknown>,
			revision?: number,
			by?: string
		): Promise<LayoutResult> {
			const draft = readDraftLayout(config, name, data);
			const [created] = await db
				.insert(layouts)
				.values({ name, draft, revisedBy: by })
				.onConflictDoNothing({ target: layouts.name })
				.returning({ revision: layouts.revision });

			return created ?? change(name, revision, () => ({ draft, ...revise(by) }));
		},

		/**
		 * Makes the draft live on every page that uses the layout, if nothing in it is wrong. With a
		 * `revision`, only if no other was saved since.
		 */
		async publish(name: string, revision?: number): Promise<LayoutResult> {
			return change(name, revision, async ({ draft: saved }, tx) => {
				const draft = validateLayout(config, name, saved);
				const fields = findLayout(config, name)?.definition.fields ?? {};
				await checkFiles(tx, findMediaIds(fields, draft.data));
				return { draft, published: draft, publishedAt: new Date() };
			});
		},

		/**
		 * Makes the draft the same as what is live again. With a `revision`, only if no other was saved
		 * since.
		 */
		async discardDraft(name: string, revision?: number, by?: string): Promise<LayoutResult> {
			return change(name, revision, ({ draft, published }) => {
				if (!published) throw notLive();
				return { draft: published, ...(isSame(draft, published) ? {} : revise(by)) };
			});
		}
	};

	async function change(
		name: string,
		revision: number | undefined,
		update: (
			layout: { draft: StoredLayout; published: StoredLayout | null },
			tx: Pick<Database, 'select'>
		) => LayoutChanges | Promise<LayoutChanges>
	): Promise<LayoutResult> {
		return db.transaction(async (tx) => {
			const [layout] = await tx
				.select({
					draft: layouts.draft,
					published: layouts.published,
					revision: layouts.revision
				})
				.from(layouts)
				.where(eq(layouts.name, name))
				.for('update');
			if (!layout) throw noContent(name);
			if (revision !== undefined && revision !== layout.revision) {
				return { newer: { revision: layout.revision, content: layout.draft.data } };
			}

			const [changed] = await tx
				.update(layouts)
				.set(await update(layout, tx))
				.where(eq(layouts.name, name))
				.returning({ revision: layouts.revision });
			if (!changed) throw noContent(name);
			return changed;
		});
	}
}
