import { describe, expect, it } from 'vitest';
import { readPageListQuery, writePageListQuery } from './page-lists.js';

const read = (search: string) => readPageListQuery(new URL(`http://site.test/${search}`));

describe('readPageListQuery', () => {
	it('reads the filters next to the search, order and page', () => {
		expect(
			read('?search=about&sort=-title&page=2&status=draft&layout=main&block=read-next&index=no')
		).toEqual({
			search: 'about',
			sort: '-title',
			page: 2,
			status: 'draft',
			layout: 'main',
			block: 'read-next',
			index: 'no'
		});
	});

	it('leaves out filters that are empty or unusable', () => {
		expect(read(`?status=gone&layout=&block=${'a'.repeat(201)}&index=maybe`)).toEqual({
			search: '',
			page: 1
		});
	});
});

describe('writePageListQuery', () => {
	it('is empty for the start of the whole list', () => {
		expect(writePageListQuery({ search: '', page: 1 })).toBe('');
	});

	it('writes what can be read again', () => {
		const query = {
			search: 'a & b',
			sort: 'title',
			page: 3,
			status: 'changed',
			layout: 'wide & low',
			block: 'hero',
			index: 'yes'
		} as const;
		expect(read(writePageListQuery(query))).toEqual(query);
	});
});
