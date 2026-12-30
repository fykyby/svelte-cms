import * as v from 'valibot';

/** How many items the lists in the admin show at once. Fills whole rows of 2, 3, 4 or 6. */
export const PER_PAGE = 24;
export const MAX_SEARCH_LENGTH = 200;
const MAX_SORT_LENGTH = 200;
const MAX_PAGE = 1_000_000;

/** One page of a longer list. */
export interface Paginated<T> {
	items: T[];
	/** How many there are on all pages together. */
	total: number;
	/** Not always the one that was asked for: past the end, it is the last one. */
	page: number;
}

export const listSchema = v.object({
	/** Empty for the whole list. */
	search: v.pipe(v.string(), v.trim(), v.maxLength(MAX_SEARCH_LENGTH)),
	page: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(MAX_PAGE)),
	/** A column, like `title`, or `-title` for the other way around. Unknown ones have no effect. */
	sort: v.optional(v.pipe(v.string(), v.maxLength(MAX_SORT_LENGTH)))
});

/** What is in the address of a page: its path, the page of the lists on it and what the visitor chose. */
export const addressSchema = v.object({
	path: v.pipe(v.string(), v.maxLength(2048)),
	page: listSchema.entries.page,
	params: v.record(v.string(), v.pipe(v.string(), v.maxLength(MAX_SEARCH_LENGTH)))
});

/** Which part of a list is shown. */
export type ListQuery = v.InferOutput<typeof listSchema>;

/** Reads an address like `?search=about&sort=-title&page=2`. An unusable page is the first one. */
export function readListQuery(url: {
	searchParams: { get(name: string): string | null };
}): ListQuery {
	const search = (url.searchParams.get('search') ?? '').slice(0, MAX_SEARCH_LENGTH).trim();
	const page = Number(url.searchParams.get('page'));
	const sort = url.searchParams.get('sort');
	return {
		search,
		page: v.is(listSchema.entries.page, page) ? page : 1,
		...(sort && sort.length <= MAX_SORT_LENGTH ? { sort } : {})
	};
}

/** The opposite: what goes after the path in an address. Empty for the start of the whole list. */
export function writeListQuery({ search, sort, page }: ListQuery): string {
	const params = [];
	if (search) params.push(`search=${encodeURIComponent(search)}`);
	if (sort) params.push(`sort=${encodeURIComponent(sort)}`);
	if (page > 1) params.push(`page=${page}`);
	return params.length ? `?${params.join('&')}` : '';
}
