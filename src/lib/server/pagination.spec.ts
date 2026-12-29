import { describe, expect, it } from 'vitest';
import { PER_PAGE } from '../core/pagination.js';
import { paginate } from './pagination.js';

const all = Array.from({ length: PER_PAGE * 2 + 1 }, (_, index) => index);
const open = (page: number, items = all) =>
	paginate(page, Promise.resolve(items.length), ({ limit, offset }) =>
		Promise.resolve(items.slice(offset, offset + limit))
	);

describe('paginate', () => {
	it('gives every item once', async () => {
		const pages = await Promise.all([open(1), open(2), open(3)]);
		expect(pages.map(({ items }) => items.length)).toEqual([PER_PAGE, PER_PAGE, 1]);
		expect(pages.flatMap(({ items }) => items)).toEqual(all);
	});

	it('gives the last page when asked for one past the end', async () => {
		expect(await open(9)).toMatchObject({ page: 3, items: [PER_PAGE * 2], total: all.length });
		expect(await open(3, all.slice(0, PER_PAGE * 2))).toMatchObject({ page: 2 });
		expect(await open(2, [])).toEqual({ page: 1, items: [], total: 0 });
	});
});
