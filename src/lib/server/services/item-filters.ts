import { or, sql, type SQL } from 'drizzle-orm';
import type { ItemFilter } from '../../core/filters.js';
import { isRelation, toRelationPattern, type AnyRelation } from '../../core/relations.js';
import { items, media } from '../db/schema.js';
import { contains } from '../search.js';

/** A version of an item. */
type Content = typeof items.published | typeof items.draft;

/** The text of a field in an item. Empty if it has none. */
export const savedText = (key: string, content: Content = items.published): SQL =>
	sql`coalesce(${content} -> 'data' ->> ${key}::text, '')`;

/** Whether the relation of an item points to one of these ids. */
export const pointsTo = (
	path: string,
	field: AnyRelation,
	ids: string[],
	content: Content
): SQL | undefined =>
	or(
		...ids.map((id) => {
			const pattern = JSON.stringify(toRelationPattern(path, field, id));
			// It is null for an item without any content, which would also be null for `not`.
			return sql`coalesce(${content} -> 'data' @> ${pattern}::jsonb, false)`;
		})
	);

/**
 * Whether an item passes a filter, by default with its live version. What is saved can be older than its field, so
 * anything of another type counts as empty, just like where it is shown.
 */
export function passesFilter(
	filter: ItemFilter,
	content: Content = items.published
): SQL | undefined {
	const { key, is, value } = filter;
	const json = sql`(${content} -> 'data' -> ${key}::text)`;
	const text = savedText(key, content);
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
			const equal = isEqual(filter, text, content);
			return is === 'is' ? equal : sql`not (${equal})`;
		}
	}
}

function isEqual({ key, field, value }: ItemFilter, text: SQL, content: Content): SQL | undefined {
	if (isRelation(field)) return pointsTo(key, field, [value].flat().map(String), content);
	if (field.kind === 'select') return isOption(text, field.options, String(value));
	return sql`lower(trim(${text})) = lower(trim(${value}::text))`;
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
