import * as v from 'valibot';

/** How many items the lists in the admin show at once. Fills whole rows of 2, 3, 4 or 6. */
export const PER_PAGE = 24;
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
	page: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(MAX_PAGE))
});

/** The page in an address like `?page=2`. Anything unusable is the first page. */
export function readPageNumber(url: {
	searchParams: { get(name: string): string | null };
}): number {
	const page = Number(url.searchParams.get('page'));
	return v.is(listSchema, { page }) ? page : 1;
}
