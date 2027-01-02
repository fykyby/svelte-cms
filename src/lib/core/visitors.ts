import { toLabel } from './labels.js';
import type { CmsConfig } from './config.js';
import type { CollectionDefinition } from './definitions.js';
import type { Field } from './fields.js';
import type { ItemFilter } from './filters.js';
import { isRecord } from './guards.js';
import type { ItemsQuery } from './items.js';
import { MAX_SEARCH_LENGTH } from './pagination.js';
import { parseSort } from './sorting.js';
import {
	findSortKeys,
	getOrderLabels,
	getSourceFields,
	getSourceLabel,
	readSourceKey
} from './sources.js';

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

/** The items that visitors can choose for a relation, by the name of their collection. */
export type RelatedOptions = ReadonlyMap<string, RelatedOption[]>;

export interface RelatedOption {
	id: string;
	/** Its value in the address. */
	slug: string;
	title: string;
}

/** Already have a meaning in the address, so a field with such a name can't be a filter. */
const RESERVED = ['page', 'sort', 'search'];
const ON = 'true';

const keysOfKind = ({ fields }: CollectionDefinition, kinds: Field['kind'][]) =>
	Object.keys(fields).filter((key) => fields[key] && kinds.includes(fields[key].kind));

/** The keys of the fields that visitors can filter by. */
export const findVisitorFilters = (collection: CollectionDefinition): string[] =>
	keysOfKind(collection, ['select', 'relation', 'relations', 'bool']).filter(
		(key) => !RESERVED.includes(key)
	);

/** The keys of the fields that visitors can search in. */
export const findVisitorSearches = (collection: CollectionDefinition): string[] =>
	keysOfKind(collection, ['text', 'textarea']);

/** The orders that visitors can choose from: dates start with the newest, and the rest with `A to Z`. */
export const findVisitorSorts = (collection: CollectionDefinition): string[] =>
	['createdAt', ...findSortKeys(collection)].flatMap((key) =>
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

const writeSort = ({ orderBy = 'createdAt', order }: Pick<ItemsQuery, 'orderBy' | 'order'>) =>
	order === 'desc' ? `-${orderBy}` : orderBy;

/** Leaves out what no longer works, as the fields may have changed since. Undefined if nothing is left. */
export function readVisitorOptions(
	collection: CollectionDefinition,
	saved: unknown
): VisitorOptions | undefined {
	if (!isRecord(saved)) return;

	const keep = (value: unknown, allowed: string[]) => {
		if (!Array.isArray(value)) return [];
		const keys = value.map((key: unknown) =>
			typeof key === 'string' ? readSourceKey(collection, key) : key
		);
		return allowed.filter((name) => keys.includes(name));
	};
	const options = {
		filters: keep(saved.filters, findVisitorFilters(collection)),
		sort: keep(saved.sort, findVisitorSorts(collection)),
		search: keep(saved.search, findVisitorSearches(collection))
	};
	return Object.values(options).some(({ length }) => length) ? options : undefined;
}

/** What lists can read from an address, apart from their page. */
export const getListParamNames = ({
	collections = []
}: Pick<CmsConfig, 'collections'>): ReadonlySet<string> =>
	new Set(['sort', 'search', ...collections.flatMap(findVisitorFilters)]);

/**
 * What an address says about the lists on a page. Leaves out anything that no list could use, such
 * as what newsletters add to links.
 */
export function readListParams(
	config: Pick<CmsConfig, 'collections'>,
	url: { searchParams: { get(name: string): string | null } }
): Record<string, string> {
	return Object.fromEntries(
		[...getListParamNames(config)].flatMap((name) => {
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

/** A value that visitors can choose for a filter. */
interface FilterOption {
	/** In the address. */
	value: string;
	label: string;
	filter: Pick<ItemFilter, 'is' | 'value'>;
}

function getFilterOptions(
	field: Field | undefined,
	label: string,
	related: RelatedOptions
): FilterOption[] {
	switch (field?.kind) {
		case 'bool':
			return [{ value: ON, label, filter: { is: 'on' } }];
		case 'select':
			return field.options.map((option) => ({
				value: option,
				label: toLabel(option),
				filter: { is: 'is', value: option }
			}));
		case 'relation':
		case 'relations':
			return (related.get(field.collection.name) ?? []).map(({ id, slug, title }) => ({
				value: slug,
				label: title,
				filter: { is: 'is', value: id }
			}));
		default:
			return [];
	}
}

const getParam = (params: ListParams, name: string) =>
	Object.hasOwn(params, name) ? params[name] : undefined;

/** Applies what a visitor chose to a list. Only what the editor allowed has an effect. */
export function applyListParams(
	query: ItemsQuery,
	{ filters, sort, search }: VisitorOptions,
	params: ListParams,
	related: RelatedOptions = new Map()
): ItemsQuery {
	const chosen = filters.flatMap((key): ItemFilter[] => {
		const field = query.collection.fields[key];
		const param = getParam(params, key);
		const option = getFilterOptions(field, key, related).find(({ value }) => value === param);
		return field && option ? [{ key, field, ...option.filter }] : [];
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
	return { orderBy: key === 'createdAt' ? undefined : key, order };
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
	params: ListParams,
	related: RelatedOptions = new Map()
): VisitorControls {
	const first = writeSort(start);
	// Visitors can always go back to how the list started.
	const orders = listOrders(collection, [first, ...sort]);
	const order = orders.find((option) => option === getParam(params, 'sort')) ?? first;

	return {
		filters: filters.flatMap((name): VisitorFilter[] => {
			const field = collection.fields[name];
			const label = getSourceLabel(collection, name);
			const param = getParam(params, name);
			const options = getFilterOptions(field, label, related);
			// A relation has no options while nothing in its collection is live.
			if (!options.length) return [];

			return [
				{
					name,
					label,
					kind: field?.kind === 'bool' ? 'switch' : 'choice',
					value: options.find(({ value }) => value === param)?.value,
					options: options.map(({ value, label }) => ({ value, label, active: value === param }))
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
