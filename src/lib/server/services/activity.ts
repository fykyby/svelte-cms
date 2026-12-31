import { and, asc, eq, gt, inArray, lt, ne, sql } from 'drizzle-orm';
import { isId } from '../../core/fields.js';
import type { DraftActivity, DraftTarget } from '../../core/presence.js';
import type { Database } from '../db/index.js';
import { draftTabs, items, layouts, pages, sharedBlocks, user } from '../db/schema.js';

export type ActivityService = ReturnType<typeof createActivityService>;

/**
 * Editors report every few seconds. One that missed a few is in a hidden tab, or was cut off before it
 * could say that it closes.
 */
const GONE_AFTER = sql`now() - interval '20 seconds'`;

const REVISIONS = {
	page: { table: pages, key: pages.id },
	item: { table: items, key: items.id },
	sharedBlock: { table: sharedBlocks, key: sharedBlocks.id },
	layout: { table: layouts, key: layouts.name }
};

export function createActivityService(db: Database) {
	return {
		/**
		 * Notes that a tab has a draft open, and returns who else does and what was saved last.
		 * Undefined if the draft doesn't exist.
		 */
		async watch(
			{ kind, id, tab }: DraftTarget & { tab: string },
			userId: string
		): Promise<DraftActivity | undefined> {
			const last = await findRevision({ kind, id });
			if (!last) return;

			const seen = { kind, draft: id, seenAt: sql`now()` };
			await db
				.insert(draftTabs)
				.values({ tab, userId, ...seen })
				// Nobody can take over the tab of someone else.
				.onConflictDoUpdate({
					target: draftTabs.tab,
					set: seen,
					setWhere: eq(draftTabs.userId, userId)
				});
			// Those that another request is changing right now can wait until the next time.
			const gone = db
				.select({ tab: draftTabs.tab })
				.from(draftTabs)
				.where(lt(draftTabs.seenAt, GONE_AFTER))
				.for('update', { skipLocked: true });
			await db.delete(draftTabs).where(inArray(draftTabs.tab, gone));

			const others = await db
				.selectDistinct({ id: user.id, name: user.name })
				.from(draftTabs)
				.innerJoin(user, eq(user.id, draftTabs.userId))
				.where(
					and(
						eq(draftTabs.kind, kind),
						eq(draftTabs.draft, id),
						ne(draftTabs.tab, tab),
						gt(draftTabs.seenAt, GONE_AFTER)
					)
				)
				.orderBy(asc(user.name));

			const toPerson = (person: { id: string; name: string }) => ({
				name: person.name,
				self: person.id === userId
			});
			return {
				revision: last.revision,
				savedBy: last.savedBy && toPerson(last.savedBy),
				others: others.map(toPerson)
			};
		},

		/** Forgets a tab whose editor closes. */
		async leave(tab: string, userId: string): Promise<void> {
			await db.delete(draftTabs).where(and(eq(draftTabs.tab, tab), eq(draftTabs.userId, userId)));
		},

		/**
		 * Changes whenever a draft on the site does, or something is published or deleted. A preview
		 * can show any of them, so it only has to load again if this is another one.
		 */
		async getSiteVersion(): Promise<string> {
			const states = [pages, items, sharedBlocks, layouts].map(
				(table) =>
					sql`(select concat_ws(':', count(*), sum(revision), max(updated_at)) from ${table})`
			);
			const [row] = await db.execute<{ version: string }>(
				sql`select md5(concat_ws('/', ${sql.join(states, sql`, `)})) as version`
			);
			return row?.version ?? '';
		}
	};

	async function findRevision({ kind, id }: DraftTarget) {
		if (kind !== 'layout' && !isId(id)) return;
		const { table, key } = REVISIONS[kind];
		const [row] = await db
			.select({ revision: table.revision, savedBy: { id: user.id, name: user.name } })
			.from(table)
			.leftJoin(user, eq(user.id, table.revisedBy))
			.where(eq(key, id));
		// Nothing was saved yet for a layout without a row.
		return row ?? (kind === 'layout' ? { revision: 0, savedBy: null } : undefined);
	}
}
