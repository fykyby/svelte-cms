import { describe, expect, it } from 'vitest';
import { nextSort, parseSort } from './sorting.js';

describe('parseSort', () => {
	it('reads the direction', () => {
		expect(parseSort('date')).toEqual({ key: 'date', order: 'asc' });
		expect(parseSort('-date')).toEqual({ key: 'date', order: 'desc' });
	});
});

describe('nextSort', () => {
	it('goes through both directions, and back to how the list was', () => {
		expect(nextSort(undefined, 'title')).toBe('title');
		expect(nextSort('title', 'title')).toBe('-title');
		expect(nextSort('-title', 'title')).toBeUndefined();
	});

	it('starts again with another column', () => {
		expect(nextSort('-title', 'status')).toBe('status');
	});
});
