import type { CmsConfig } from './config.js';
import { toDay } from './days.js';
import type { CollectionDefinition } from './definitions.js';
import { isId, type Field } from './fields.js';
import { isRecord } from './guards.js';
import { isRelation } from './relations.js';

/** The conditions for each kind of field. Others can't be filtered. */
const CONDITIONS = {
	select: ['is', 'not', 'same'],
	relation: ['current', 'is', 'not', 'same'],
	relations: ['current', 'is', 'not', 'same'],
	bool: ['on', 'off'],
	date: ['upcoming', 'past', 'after', 'before'],
	number: ['equals', 'min', 'max'],
	text: ['is', 'contains', 'same'],
	textarea: ['contains'],
	image: ['set', 'empty'],
	file: ['set', 'empty']
} as const satisfies Partial<Record<Field['kind'], readonly string[]>>;

type FilterableKind = keyof typeof CONDITIONS;
export type FilterCondition = (typeof CONDITIONS)[FilterableKind][number];

/** The conditions that compare with a value. */
const WITH_VALUE: readonly FilterCondition[] = [
	'is',
	'not',
	'after',
	'before',
	'equals',
	'min',
	'max',
	'contains'
];

/** Keeps only some items of a collection in a list, as an editor sets it. */
export interface ListFilter {
	/** The key of the item's field. */
	field: string;
	/**
	 * `same` compares with the field of the item that the page shows, `current` with that item itself,
	 * and `upcoming` and `past` with today.
	 */
	is: FilterCondition;
	/** Empty until the editor has filled it in. */
	value?: string | number | null;
}

/** A filter that is ready to use: it doesn't depend on the page or the day anymore. */
export interface ItemFilter {
	key: string;
	field: Field;
	is: Exclude<FilterCondition, 'same' | 'current' | 'upcoming' | 'past'> | 'from' | 'never';
	/** For relations also several ids, of which an item needs one. */
	value?: string | number | string[];
}

export const needsValue = (condition: FilterCondition): boolean => WITH_VALUE.includes(condition);

/**
 * What can be asked about a field of a collection. `shown` is the collection whose items the page
 * shows, one at a time, to compare with.
 */
export function findConditions(
	{ name, fields }: CollectionDefinition,
	key: string,
	shown?: CollectionDefinition
): FilterCondition[] {
	const field = Object.hasOwn(fields, key) ? fields[key] : undefined;
	const conditions: readonly FilterCondition[] =
		field && Object.hasOwn(CONDITIONS, field.kind) ? CONDITIONS[field.kind as FilterableKind] : [];

	return conditions.filter((condition) => {
		if (condition === 'same') return shown?.name === name;
		if (condition !== 'current') return true;
		return isRelation(field) && shown?.name === field.collection.name;
	});
}

/** The keys of the fields that items can be filtered by. */
export function findFilterFields(collection: CollectionDefinition): string[] {
	return Object.keys(collection.fields).filter((key) => findConditions(collection, key).length);
}

/** Starts a filter with one of the conditions of its field. */
export function createFilter(field: string, definition: Field, is: FilterCondition): ListFilter {
	return needsValue(is) ? { field, is, value: readValue(definition, undefined) } : { field, is };
}

/** Leaves out filters that no longer work, as the fields may have changed since. */
export function readFilters(
	collection: CollectionDefinition,
	shown: CollectionDefinition | undefined,
	saved: unknown
): ListFilter[] {
	if (!Array.isArray(saved)) return [];

	return saved.flatMap((filter: unknown): ListFilter[] => {
		if (!isRecord(filter) || typeof filter.field !== 'string') return [];
		const { field: key, value } = filter;
		const is = findConditions(collection, key, shown).find((name) => name === filter.is);
		const field = collection.fields[key];
		if (!field || !is) return [];
		if (!needsValue(is)) return [{ field: key, is }];

		// Without this, an option that was removed would turn into the first one.
		if (field.kind === 'select' && !field.options.some((option) => option === value)) return [];
		return [{ field: key, is, value: readValue(field, value) }];
	});
}

function readValue(field: Field, value: unknown): string | number | null {
	// Compares with one item, even if the field has several.
	if (isRelation(field)) return isId(value) ? value : '';
	const read = field.read(value);
	return typeof read === 'string' || typeof read === 'number' ? read : null;
}

/** Whether an editor still has to fill in the value. */
export const isIncomplete = ({ is, value }: ListFilter): boolean =>
	needsValue(is) &&
	(value === undefined || value === null || (typeof value === 'string' && !value.trim()));

/** Fills in the day and the item that the page shows. */
export function resolveFilters(
	{ timeZone }: Pick<CmsConfig, 'timeZone'>,
	{ fields }: CollectionDefinition,
	filters: ListFilter[],
	current: { id: string; data: Record<string, unknown> } | undefined
): ItemFilter[] {
	const today = toDay(new Date(), timeZone);

	return filters.flatMap((filter): ItemFilter[] => {
		const { field: key, is, value } = filter;
		const field = fields[key];
		if (!field || isIncomplete(filter)) return [];

		if (is === 'upcoming') return [{ key, field, is: 'from', value: today }];
		if (is === 'past') return [{ key, field, is: 'before', value: today }];
		if (is === 'current') return [{ key, field, is: current ? 'is' : 'never', value: current?.id }];
		if (is === 'same') {
			const own = field.read(current?.data[key]);
			// Items without a category aren't related to each other.
			const isEmpty = Array.isArray(own) ? !own.length : typeof own !== 'string' || !own.trim();
			if (isEmpty) return [{ key, field, is: 'never' }];
			return [{ key, field, is: 'is', value: own as string | string[] }];
		}
		return [{ key, field, is, value: value ?? undefined }];
	});
}
