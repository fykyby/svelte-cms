import { describe, expect, it } from 'vitest';
import { readPageNumber } from './pagination.js';

describe('readPageNumber', () => {
	it.each([
		['?page=3', 3],
		['', 1],
		['?page=', 1],
		['?page=0', 1],
		['?page=-2', 1],
		['?page=1.5', 1],
		['?page=1e99', 1],
		['?page=abc', 1]
	])('reads "%s" as %i', (search, page) => {
		expect(readPageNumber(new URL(`http://site.test/${search}`))).toBe(page);
	});
});
