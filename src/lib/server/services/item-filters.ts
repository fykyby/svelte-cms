import { sql, type SQL } from 'drizzle-orm';
import type { ItemFilter } from '../../core/filters.js';
import { items, media } from '../db/schema.js';
import { contains } from '../search.js';

/** The text of a field in the live version of an item. Empty if it has none. */
export const savedText = (key: string): SQL =>
	sql`coalesce(${items.published} -> 'data' ->> ${key}::text, '')`;

/**
 * Whether the live version of an item passes a filter. What is saved can be older than its field, so
 * anything of another type counts as empty, just like where it is shown.
 */
export function passesFilter({ key, field, is, value }: ItemFilter): SQL | undefined {
	const json = sql`(${items.published} -> 'data' -> ${key}::text)`;
	const text = savedText(key);
	// Conditions can be checked in any order, so only a `case` keeps other values out of the cast.
	const number = sql`(case when jsonb_typeof(${json}) = 'number' then ${json}::text::numeric end)`;
	// Dates are saved in a way that sorts them, but not in the order of every language.
	const day = sql`(case when ${text} ~ '^\\d{4}-\\d{2}-\\d{2}$' then ${text} end) collate "C"`;
	const file = sql`exists (select 1 from ${media} where ${media.id}::text = ${text})`;

	switch (is) {
		case 'never':
			return sql`false`;
		case 'on':
			return sql`${json} is not distinct from 'true'::jsonb`;
		case 'off':
			return sql`${json} is distinct from 'true'::jsonb`;
		case 'set':
			return file;
		case 'empty':
			return sql`not ${file}`;
		case 'equals':
			return sql`${number} = ${value}::numeric`;
		case 'min':
			return sql`${number} >= ${value}::numeric`;
		case 'max':
			return sql`${number} <= ${value}::numeric`;
		case 'before':
			return sql`${day} < ${value}::text`;
		case 'after':
			return sql`${day} > ${value}::text`;
		case 'from':
			return sql`${day} >= ${value}::text`;
		case 'contains':
			return contains(String(value).trim(), sql`${text}`);
		case 'is':
		case 'not': {
			const equal =
				field.kind === 'select'
					? isOption(text, field.options, String(value))
					: sql`lower(trim(${text})) = lower(trim(${value}::text))`;
			return is === 'is' ? equal : sql`not (${equal})`;
		}
	}
}

/** Without a valid option, an item has the first one. */
function isOption(text: SQL, options: readonly string[], value: string): SQL {
	const [fallback, ...others] = options;
	if (value !== fallback || !others.length) {
		return value === fallback ? sql`true` : sql`${text} = ${value}`;
	}
	return sql`${text} not in (${sql.join(
		others.map((option) => sql`${option}`),
		sql`, `
	)})`;
}
