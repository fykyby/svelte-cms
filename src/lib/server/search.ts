import { ilike, or, type SQL } from 'drizzle-orm';

/** Whether one of the columns contains the text, in any case. Undefined without a search. */
export function contains(search: string, ...columns: Parameters<typeof ilike>[0][]) {
	if (!search) return undefined;
	const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
	return or(...columns.map((column): SQL => ilike(column, pattern)));
}
