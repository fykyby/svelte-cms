import { m } from '../paraglide/messages.js';
import { getFieldLabel } from './labels.js';
import type { CollectionDefinition } from './definitions.js';
import { date, link, type Field, type Fields } from './fields.js';
import { getCurrentKey } from './migrations.js';
import { isRelation, type AnyRelation } from './relations.js';

/** What an item has besides its fields. Collections can't have fields with these names. */
const INFO: Fields = {
	url: link({ label: m.address }),
	createdAt: date({ label: m.created }),
	updatedAt: date({ label: m.updated })
};
const SORTABLE: readonly Field['kind'][] = ['text', 'number', 'date', 'time'];
/** Kinds that still say something as a list, like `News, Events`. */
const JOINABLE: readonly Field['kind'][] = ['text', 'select'];

const ORDER_LABELS = {
	text: { asc: m.a_to_z, desc: m.z_to_a },
	number: { asc: m.lowest_first, desc: m.highest_first },
	date: { asc: m.oldest_first, desc: m.newest_first },
	time: { asc: m.earliest_first, desc: m.latest_first }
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
			{ ...field, label: `${getFieldLabel(key, relation)}: ${getFieldLabel(name, field)}` }
		]);
}

export const getSourceLabel = (collection: CollectionDefinition, key: string): string =>
	getFieldLabel(key, getSourceFields(collection)[key]);

/**
 * Reads the saved key of a source, like `category.name`, or the order of a list, like `-date`. Fields
 * may have been renamed since. Editors could also once choose when an item first went live: content
 * that was saved then gets when it was created instead.
 */
export function readSourceKey(collection: CollectionDefinition, key: string): string {
	const [sign, path] = key.startsWith('-') ? ['-', key.slice(1)] : ['', key];
	return sign + readFieldPath(collection, path).replace(/(^|\.)publishedAt$/, '$1createdAt');
}

/** Follows renamed fields, also those of the items that relations point to. */
export function readFieldPath(collection: CollectionDefinition, path: string): string {
	const [first = '', ...rest] = path.split('.');
	const key = getCurrentKey(collection, first);
	if (!rest.length) return key;
	const field = Object.hasOwn(collection.fields, key) ? collection.fields[key] : undefined;
	const nested = rest.join('.');
	return `${key}.${isRelation(field) ? readFieldPath(field.collection, nested) : nested}`;
}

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
	const { asc, desc } =
		ORDER_LABELS[kind === 'text' || kind === 'number' || kind === 'time' ? kind : 'date'];
	return { asc: asc(), desc: desc() };
}
