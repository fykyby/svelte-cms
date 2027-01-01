import type { CollectionDefinition } from './definitions.js';
import { date, link, type Field, type Fields } from './fields.js';
import { toLabel } from './labels.js';
import { isRelation, type AnyRelation } from './relations.js';

/** What an item has besides its fields. Collections can't have fields with these names. */
const INFO: Fields = {
	url: link({ label: 'Address' }),
	createdAt: date({ label: 'Created' }),
	updatedAt: date({ label: 'Updated' })
};
const SORTABLE: readonly Field['kind'][] = ['text', 'number', 'date', 'time'];
/** Kinds that still say something as a list, like `News, Events`. */
const JOINABLE: readonly Field['kind'][] = ['text', 'select'];

const ORDER_LABELS = {
	text: { asc: 'A to Z', desc: 'Z to A' },
	number: { asc: 'Lowest first', desc: 'Highest first' },
	date: { asc: 'Oldest first', desc: 'Newest first' },
	time: { asc: 'Earliest first', desc: 'Latest first' }
};

/**
 * What an item has to show: its fields, and what the CMS adds to them. After a relation come the
 * fields of the item it points to, like `category.name`. Those of several items are shown as a list.
 */
export const getSourceFields = ({ fields }: CollectionDefinition): Fields => ({
	...Object.fromEntries(
		Object.entries(fields).flatMap(([key, field]): [string, Field][] =>
			isRelation(field) ? [[key, field], ...getRelatedFields(key, field)] : [[key, field]]
		)
	),
	...INFO
});

function getRelatedFields(key: string, relation: AnyRelation): [string, Field][] {
	return Object.entries({ ...relation.collection.fields, ...INFO })
		.filter(([, { kind }]) => relation.kind === 'relation' || JOINABLE.includes(kind))
		.map(([name, field]) => [
			`${key}.${name}`,
			{ ...field, label: `${relation.label ?? toLabel(key)}: ${field.label ?? toLabel(name)}` }
		]);
}

export const getSourceLabel = (collection: CollectionDefinition, key: string): string =>
	getSourceFields(collection)[key]?.label ?? toLabel(key);

/**
 * Editors could once choose when an item first went live. Content that was saved then gets when it was
 * created instead. Also reads the order of a list, like `-publishedAt`.
 */
export const readSourceKey = (key: string): string =>
	key.replace(/(^|[.-])publishedAt$/, '$1createdAt');

/** The keys that items can be sorted by, instead of when they were created. */
export function findSortKeys({ fields }: CollectionDefinition): string[] {
	const sortable = Object.keys(fields).filter(
		(key) => fields[key] && SORTABLE.includes(fields[key].kind)
	);
	return ['updatedAt', ...sortable];
}

/** What the two orders are called for a field. Without one, items are sorted by when they were created. */
export function getOrderLabels(
	collection: CollectionDefinition,
	key = 'createdAt'
): Record<'asc' | 'desc', string> {
	const kind = getSourceFields(collection)[key]?.kind;
	return kind === 'text' || kind === 'number' || kind === 'time'
		? ORDER_LABELS[kind]
		: ORDER_LABELS.date;
}
