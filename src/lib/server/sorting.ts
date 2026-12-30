import { sql, type Column, type SQL } from 'drizzle-orm';
import type { PageStatus } from '../core/page-settings.js';
import { parseSort } from '../core/sorting.js';

const STATUSES: PageStatus[] = ['draft', 'changed', 'published'];

/** The position of a text in a list. Null if it isn't in there. */
export const positionIn = (values: readonly string[], text: SQL): SQL =>
	sql`array_position(array[${sql.join(
		values.map((value) => sql`${value}::text`),
		sql`, `
	)}], ${text})`;

/** From drafts to what is live as it is. */
export const statusRank = (status: SQL): SQL => positionIn(STATUSES, status);

/**
 * The order that someone chose for a list, to put before the usual one. Empty if there is none, or its
 * column doesn't exist. Rows without a value always go last.
 */
export function sortBy(
	sort: string | undefined,
	columns: Record<string, SQL | Column | undefined>
): SQL[] {
	if (!sort) return [];
	const { key, order } = parseSort(sort);
	const column = Object.hasOwn(columns, key) ? columns[key] : undefined;
	return column ? [sql`${column} ${sql.raw(order)} nulls last`] : [];
}
