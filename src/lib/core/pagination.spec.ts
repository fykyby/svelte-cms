import { describe, expect, it } from 'vitest';
import { MAX_SEARCH_LENGTH, readListQuery, writeListQuery } from './pagination.js';

const read = (search: string) => readListQuery(new URL(`http://site.test/${search}`));

describe('readListQuery', () => {
	it.each([
		['?page=3', 3],
		['', 1],
		['?page=', 1],
		['?page=0', 1],
		['?page=-2', 1],
		['?page=1.5', 1],
		['?page=1e99', 1],
		['?page=abc', 1]
	])('reads "%s" as page %i', (search, page) => {
		expect(read(search)).toEqual({ search: '', page });
	});

	it('leaves out an order that is empty or too long', () => {
		expect(read('?sort=')).toEqual({ search: '', page: 1 });
		expect(read(`?sort=${'a'.repeat(999)}`)).toEqual({ search: '', page: 1 });
	});

	it('trims and shortens the search', () => {
		expect(read('?search=+about+us+').search).toBe('about us');
		expect(read(`?search=${'a'.repeat(999)}`).search).toHaveLength(MAX_SEARCH_LENGTH);
	});
});

describe('writeListQuery', () => {
	it('leaves out what is not needed', () => {
		expect(writeListQuery({ search: '', page: 1 })).toBe('');
		expect(writeListQuery({ search: '', page: 2 })).toBe('?page=2');
		expect(writeListQuery({ search: 'a', page: 1 })).toBe('?search=a');
	});

	it('can be read back', () => {
		const query = { search: '100% & /über?#+', sort: '-title', page: 4 };
		expect(read(writeListQuery(query))).toEqual(query);
	});
});
