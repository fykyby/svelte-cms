/** What a list is sorted by, as it is in an address: `date`, or `-date` for the other way around. */
export interface Sorting {
	key: string;
	order: 'asc' | 'desc';
}

export function parseSort(sort: string): Sorting {
	return sort.startsWith('-') ? { key: sort.slice(1), order: 'desc' } : { key: sort, order: 'asc' };
}

/**
 * What a click on the heading of a column leads to: sorted by it, then the other way around, then as
 * the list was at first. That is undefined, as an address leaves it out.
 */
export function nextSort(current: string | undefined, key: string): string | undefined {
	if (current === key) return `-${key}`;
	return current === `-${key}` ? undefined : key;
}
