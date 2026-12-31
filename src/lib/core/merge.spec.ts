import { describe, expect, it } from 'vitest';
import { isSame, mergeOrder, mergeRecords } from './merge.js';

describe('mergeRecords', () => {
	const base = { title: 'Old', text: 'Old', note: 'Old' };

	it('combines changes to different entries', () => {
		const mine = { ...base, title: 'Mine' };
		const theirs = { ...base, text: 'Theirs' };

		expect(mergeRecords({ base, mine, theirs })).toEqual({
			values: { title: 'Mine', text: 'Theirs', note: 'Old' },
			conflicts: []
		});
	});

	it('finds what both changed, and keeps the side that was chosen', () => {
		const versions = {
			base,
			mine: { ...base, title: 'Mine' },
			theirs: { ...base, title: 'Theirs' }
		};

		expect(mergeRecords(versions).conflicts).toEqual([
			{ key: 'title', base: 'Old', mine: 'Mine', theirs: 'Theirs' }
		]);
		expect(mergeRecords(versions, { title: 'theirs' })).toEqual({
			values: { ...base, title: 'Theirs' },
			conflicts: []
		});
		expect(mergeRecords(versions, { title: 'mine' }).values.title).toBe('Mine');
	});

	it('has no conflict if both made the same change', () => {
		const same = { ...base, title: 'Same' };
		expect(mergeRecords({ base, mine: same, theirs: { ...same } }).conflicts).toEqual([]);
	});

	it('removes what one side removed, unless the other changed it', () => {
		const removed = { text: 'Old', note: 'Old' };

		expect(mergeRecords({ base, mine: base, theirs: removed }).values).toEqual(removed);
		expect(mergeRecords({ base, mine: removed, theirs: base }).values).toEqual(removed);

		const versions = { base, mine: removed, theirs: { ...base, title: 'Theirs' } };
		expect(mergeRecords(versions).conflicts).toEqual([
			{ key: 'title', base: 'Old', mine: undefined, theirs: 'Theirs' }
		]);
		expect(mergeRecords(versions, { title: 'mine' }).values).toEqual(removed);
	});
});

describe('mergeOrder', () => {
	const merge = (base: string, mine: string, theirs: string, choice?: 'mine' | 'theirs') => {
		// What one side removed is gone.
		const kept = [...new Set(mine + theirs)].filter(
			(key) => !base.includes(key) || (mine.includes(key) && theirs.includes(key))
		);
		const { order, conflict } = mergeOrder(
			{ base: [...base], mine: [...mine], theirs: [...theirs] },
			kept,
			choice
		);
		return order.join('') + (conflict ? '!' : '');
	};

	it('keeps the order of the side that moved something', () => {
		expect(merge('abc', 'cab', 'abc')).toBe('cab');
		expect(merge('abc', 'abc', 'cab')).toBe('cab');
	});

	it('keeps what either side added next to its neighbor', () => {
		expect(merge('abc', 'axbc', 'abcy')).toBe('axbcy');
		expect(merge('ab', 'xab', 'yab')).toBe('xyab');
		expect(merge('abc', 'cab', 'abyc')).toBe('caby');
		expect(merge('', 'x', 'y')).toBe('xy');
	});

	it('leaves out what was removed', () => {
		expect(merge('abc', 'ac', 'abcy')).toBe('acy');
		expect(merge('abc', 'axbc', 'bc')).toBe('xbc');
	});

	it('only has a conflict if both moved something differently', () => {
		expect(merge('abc', 'cab', 'bac')).toBe('cab!');
		expect(merge('abc', 'cab', 'bac', 'mine')).toBe('cab');
		expect(merge('abc', 'cab', 'bac', 'theirs')).toBe('bac');
		expect(merge('abc', 'cab', 'cab')).toBe('cab');
	});
});

describe('isSame', () => {
	it('ignores the order of keys, but not that of lists', () => {
		expect(isSame({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 })).toBe(true);
		expect(isSame([1, 2], [2, 1])).toBe(false);
	});

	it('tells empty values apart', () => {
		expect(isSame(null, {})).toBe(false);
		expect(isSame([], {})).toBe(false);
		expect(isSame({ a: undefined }, { b: undefined })).toBe(false);
	});
});
