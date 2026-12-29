import type { CollectionDefinition } from './definitions.js';
import { date, link, type Field, type Fields } from './fields.js';
import { toLabel } from './labels.js';

/** What an item has besides its fields. Collections can't have fields with these names. */
const INFO: Fields = {
	url: link({ label: 'Address' }),
	publishedAt: date({ label: 'First published' })
};
const SORTABLE: readonly Field['kind'][] = ['text', 'number', 'date', 'time'];

const ORDER_LABELS = {
	text: { asc: 'A to Z', desc: 'Z to A' },
	number: { asc: 'Lowest first', desc: 'Highest first' },
	date: { asc: 'Oldest first', desc: 'Newest first' },
	time: { asc: 'Earliest first', desc: 'Latest first' }
};

/** What an item has to show: its fields, and what the CMS adds to them. */
export const getSourceFields = ({ fields }: CollectionDefinition): Fields => ({
	...fields,
	...INFO
});

export const getSourceLabel = (collection: CollectionDefinition, key: string): string =>
	getSourceFields(collection)[key]?.label ?? toLabel(key);

/** The keys of the fields that items can be sorted by. */
export function findSortFields({ fields }: CollectionDefinition): string[] {
	return Object.keys(fields).filter((key) => fields[key] && SORTABLE.includes(fields[key].kind));
}

/** What the two orders are called for a field. Without one, items are sorted by when they went live. */
export function getOrderLabels(
	collection: CollectionDefinition,
	key = 'publishedAt'
): Record<'asc' | 'desc', string> {
	const kind = getSourceFields(collection)[key]?.kind;
	return kind === 'text' || kind === 'number' || kind === 'time'
		? ORDER_LABELS[kind]
		: ORDER_LABELS.date;
}
