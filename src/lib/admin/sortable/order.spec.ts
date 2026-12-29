import { expect, it } from 'vitest';
import { findTarget, moveItem } from './order.js';

it('moves items within the list only', () => {
	const items = ['a', 'b', 'c'];

	moveItem(items, 0, 2);
	expect(items).toEqual(['b', 'c', 'a']);
	moveItem(items, 2, 0);
	expect(items).toEqual(['a', 'b', 'c']);
	moveItem(items, 0, -1);
	moveItem(items, 2, 3);
	expect(items).toEqual(['a', 'b', 'c']);
});

it('finds the new place by the middle of the other items', () => {
	// The second one is taller, like an unfolded item.
	const boxes = [
		{ top: 0, bottom: 40 },
		{ top: 50, bottom: 250 },
		{ top: 260, bottom: 300 }
	];

	expect(findTarget(boxes, 0, 0)).toBe(0);
	expect(findTarget(boxes, 0, 100)).toBe(0);
	expect(findTarget(boxes, 0, 111)).toBe(1);
	expect(findTarget(boxes, 0, 260)).toBe(2);
	expect(findTarget(boxes, 2, -109)).toBe(2);
	expect(findTarget(boxes, 2, -111)).toBe(1);
	expect(findTarget(boxes, 2, -260)).toBe(0);
});
