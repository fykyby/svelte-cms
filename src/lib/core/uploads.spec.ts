import { expect, it } from 'vitest';
import { readUploadListQuery, uploadListPath, writeUploadListQuery } from './uploads.js';

const read = (query: string) => readUploadListQuery(new URL(`https://site.test/${query}`));

it('keeps the search, order, filter and page in the address', () => {
	const address = '?search=ada%40site.test&sort=-size&page=2&usage=unused';
	const query = { search: 'ada@site.test', sort: '-size', page: 2, usage: 'unused' } as const;
	expect(read(address)).toEqual(query);
	expect(writeUploadListQuery(query)).toBe(address);
	expect(writeUploadListQuery({ search: '', page: 1 })).toBe('');
	expect(uploadListPath('a b')).toBe('/_/admin/media/uploads?search=a%20b');
});

it('ignores a filter that does not exist', () => {
	expect(read('?usage=nonsense')).toEqual({ search: '', page: 1 });
});
