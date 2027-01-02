import { eq, sql } from 'drizzle-orm';
import { m } from '../../paraglide/messages.js';
import { ContentError } from '../../core/content.js';
import { NO_FOCUS, type FocusTarget, type SearchFocus } from '../../core/search-focus.js';
import type { Database } from '../db/index.js';
import { items, pages } from '../db/schema.js';

export type SearchFocusService = ReturnType<typeof createSearchFocusService>;

const TABLES = { page: pages, item: items };

/** Knows what pages and items should be found for. It isn't part of a draft, as visitors never get it. */
export function createSearchFocusService(db: Database) {
	return {
		async get({ kind, id }: FocusTarget): Promise<SearchFocus> {
			const table = TABLES[kind];
			const [row] = await db.select({ focus: table.focus }).from(table).where(eq(table.id, id));
			return row?.focus ?? NO_FOCUS;
		},

		async save({ kind, id }: FocusTarget, { phrase, more, intent }: SearchFocus): Promise<void> {
			const table = TABLES[kind];
			const others = [...new Set(more)].filter((other) => other !== phrase);
			const isEmpty = !phrase && !others.length && !intent;
			const saved = await db
				.update(table)
				.set({
					focus: isEmpty ? null : { phrase, more: others, intent },
					// The page or item itself is still as it was.
					updatedAt: sql`${table.updatedAt}`
				})
				.where(eq(table.id, id))
				.returning({ id: table.id });
			if (!saved.length) throw new ContentError(m.this_no_longer_exists());
		}
	};
}
