import type { CmsConfig } from './config.js';
import type { CollectionDefinition } from './definitions.js';
import type { Field } from './fields.js';
import type { ItemFilter } from './filters.js';
import { isRecord } from './guards.js';
import type { ItemsQuery } from './items.js';
import { toLabel } from './labels.js';
import { MAX_SEARCH_LENGTH } from './pagination.js';
import { findSortFields, getOrderLabels, getSourceFields, getSourceLabel } from './sources.js';

/** What visitors can do with a filled list, as an editor sets it. */
export interface VisitorOptions {
	/** The keys of the fields to filter by. */
	filters: string[];
	/** The orders to choose from, as they are in the address: `title`, or `-date` for the opposite. */
	sort: string[];
	/** The keys of the fields to search in. */
	search: string[];
}

/** What visitors chose, from an address like `?category=news&sort=-date&search=svelte`. */
export type ListParams = Readonly<Record<string, string>>;

/** What a component needs to let visitors filter, sort and search a list. */
export interface VisitorControls {
	filters: VisitorFilter[];
	/** The orders to choose from, such as `-date`. Undefined if there is no choice. */
	sort?: { options: (ControlOption & { order: string })[] };
	/** Undefined if visitors can't search. */
	search?: { value: string };
}

export interface VisitorFilter {
	/** Its name in the address. */
	name: string;
	label: string;
	/** A `switch` is either `true` or not in the address. */
	kind: 'choice' | 'switch';
	/** Undefined while it shows everything. */
	value?: string;
	options: ControlOption[];
}

export interface ControlOption {
	/** Its value in the address. Undefined to leave it out, as that is what the list starts with. */
	value?: string;
	label: string;
	active: boolean;
}

/** Already have a meaning in the address, so a field with such a name can't be a filter. */
const RESERVED = ['page', 'sort', 'search'];
const ON = 'true';

const keysOfKind = ({ fields }: CollectionDefinition, kinds: Field['kind'][]) =>
	Object.keys(fields).filter((key) => fields[key] && kinds.includes(fields[key].kind));

/** The keys of the fields that visitors can filter by. */
export const findVisitorFilters = (collection: CollectionDefinition): string[] =>
	keysOfKind(collection, ['select', 'bool']).filter((key) => !RESERVED.includes(key));

/** The keys of the fields that visitors can search in. */
export const findVisitorSearches = (collection: CollectionDefinition): string[] =>
	keysOfKind(collection, ['text', 'textarea']);

/** The orders that visitors can choose from: dates start with the newest, and the rest with `A to Z`. */
export const findVisitorSorts = (collection: CollectionDefinition): string[] =>
	['publishedAt', ...findSortFields(collection)].flatMap((key) =>
		getSourceFields(collection)[key]?.kind === 'date' ? [`-${key}`, key] : [key, `-${key}`]
	);

export function getSortLabel(collection: CollectionDefinition, sort: string): string {
	const { key, order } = parseSort(sort);
	const label = getOrderLabels(collection, key)[order];
	return `${getSourceLabel(collection, key)}: ${lowerFirst(label)}`;
}

/** `Newest first` becomes `newest first`, but `A to Z` stays. */
const lowerFirst = (text: string) =>
	/^\p{Lu}\p{Ll}/u.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;

function parseSort(sort: string): { key: string; order: 'asc' | 'desc' } {
	return sort.startsWith('-') ? { key: sort.slice(1), order: 'desc' } : { key: sort, order: 'asc' };
}

const writeSort = ({ orderBy = 'publishedAt', order }: Pick<ItemsQuery, 'orderBy' | 'order'>) =>
	order === 'desc' ? `-${orderBy}` : orderBy;

/** Leaves out what no longer works, as the fields may have changed since. Undefined if nothing is left. */
export function readVisitorOptions(
	collection: CollectionDefinition,
	saved: unknown
): VisitorOptions | undefined {
	if (!isRecord(saved)) return;

	const keep = (value: unknown, allowed: string[]) =>
		Array.isArray(value) ? allowed.filter((name) => value.includes(name)) : [];
	const options = {
		filters: keep(saved.filters, findVisitorFilters(collection)),
		sort: keep(saved.sort, findVisitorSorts(collection)),
		search: keep(saved.search, findVisitorSearches(collection))
	};
	return Object.values(options).some(({ length }) => length) ? options : undefined;
}

/**
 * What an address says about the lists on a page. Leaves out anything that no list could use, such
 * as what newsletters add to links.
 */
export function readListParams(
	{ collections = [] }: Pick<CmsConfig, 'collections'>,
	url: { searchParams: { get(name: string): string | null } }
): Record<string, string> {
	const names = new Set(['sort', 'search', ...collections.flatMap(findVisitorFilters)]);
	return Object.fromEntries(
		[...names].flatMap((name) => {
			const value = (url.searchParams.get(name) ?? '').slice(0, MAX_SEARCH_LENGTH).trim();
			return value ? [[name, value]] : [];
		})
	);
}

/** An address with other choices. It starts at the first page again, unless it says which one. */
export function changeListParams(
	{ pathname, search }: Pick<URL, 'pathname' | 'search'>,
	changes: Record<string, string | number | undefined>
): string {
	const params = new URLSearchParams(search);
	for (const [name, value] of Object.entries({ page: undefined, ...changes })) {
		if (value === undefined || value === '' || (name === 'page' && Number(value) === 1)) {
			params.delete(name);
		} else {
			params.set(name, String(value));
		}
	}
	return params.size ? `${pathname}?${params}` : pathname;
}

/** What a visitor chose for a filter. Undefined if it isn't one of its options. */
function findChosen(field: Field | undefined, param: string | undefined): string | undefined {
	if (field?.kind === 'bool') return param === ON ? ON : undefined;
	return field?.kind === 'select' ? field.options.find((option) => option === param) : undefined;
}

const getParam = (params: ListParams, name: string) =>
	Object.hasOwn(params, name) ? params[name] : undefined;

/** Applies what a visitor chose to a list. Only what the editor allowed has an effect. */
export function applyListParams(
	query: ItemsQuery,
	{ filters, sort, search }: VisitorOptions,
	params: ListParams
): ItemsQuery {
	const chosen = filters.flatMap((key): ItemFilter[] => {
		const field = query.collection.fields[key];
		const value = findChosen(field, getParam(params, key));
		if (!field || value === undefined) return [];
		return [field.kind === 'bool' ? { key, field, is: 'on' } : { key, field, is: 'is', value }];
	});
	const order = sort.find((option) => option === getParam(params, 'sort'));
	const text = search.length ? getParam(params, 'search') : undefined;

	return {
		...query,
		...(order === undefined ? {} : toOrder(order)),
		filters: [...(query.filters ?? []), ...chosen],
		...(text === undefined ? {} : { search: { text, keys: search } })
	};
}

function toOrder(sort: string): Pick<ItemsQuery, 'orderBy' | 'order'> {
	const { key, order } = parseSort(sort);
	return { orderBy: key === 'publishedAt' ? undefined : key, order };
}

/**
 * Puts the two orders of a field next to each other, as they mean the same in opposite directions.
 * Those of the field that the list starts with, which is the first one, go before the others.
 */
function listOrders(collection: CollectionDefinition, [first = '', ...others]: string[]): string[] {
	const orders = findVisitorSorts(collection).filter(
		(option) => option === first || others.includes(option)
	);
	const isFirst = (option: string) => parseSort(option).key === parseSort(first).key;
	return [...orders.filter(isFirst), ...orders.filter((option) => !isFirst(option))];
}

/** What visitors can choose in a list, and what they chose. `start` is how it is sorted at first. */
export function getVisitorControls(
	collection: CollectionDefinition,
	{ filters, sort, search }: VisitorOptions,
	start: Pick<ItemsQuery, 'orderBy' | 'order'>,
	params: ListParams
): VisitorControls {
	const first = writeSort(start);
	// Visitors can always go back to how the list started.
	const orders = listOrders(collection, [first, ...sort]);
	const order = orders.find((option) => option === getParam(params, 'sort')) ?? first;

	return {
		filters: filters.flatMap((name): VisitorFilter[] => {
			const field = collection.fields[name];
			if (field?.kind !== 'select' && field?.kind !== 'bool') return [];

			const label = getSourceLabel(collection, name);
			const value = findChosen(field, getParam(params, name));
			const isSwitch = field.kind === 'bool';
			const options = isSwitch
				? [{ value: ON, label }]
				: field.options.map((option) => ({ value: option, label: toLabel(option) }));
			return [
				{
					name,
					label,
					kind: isSwitch ? 'switch' : 'choice',
					value,
					options: options.map((option) => ({ ...option, active: option.value === value }))
				}
			];
		}),
		sort:
			sort.length && orders.length > 1
				? {
						options: orders.map((option) => ({
							order: option,
							value: option === first ? undefined : option,
							label: getSortLabel(collection, option),
							active: option === order
						}))
					}
				: undefined,
		search: search.length ? { value: getParam(params, 'search') ?? '' } : undefined
	};
}
