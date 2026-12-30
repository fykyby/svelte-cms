import { describe, expect, it } from 'vitest';
import { ContentError } from '../core/content.js';
import { changeEach } from './bulk.js';

describe('changeEach', () => {
	it('changes the others when some are refused', async () => {
		const result = await changeEach(['a', 'b', 'c'], (id) =>
			id === 'b' ? Promise.reject(new ContentError('Not this one')) : Promise.resolve()
		);
		expect(result).toEqual({
			done: ['a', 'c'],
			failed: [{ id: 'b', message: 'Not this one' }]
		});
	});

	it('changes each only once', async () => {
		const changed: string[] = [];
		await changeEach(['a', 'b', 'a'], (id) => {
			changed.push(id);
			return Promise.resolve();
		});
		expect(changed).toEqual(['a', 'b']);
	});

	it('works in any order when one has to wait for another', async () => {
		const live = new Set<string>();
		const result = await changeEach(['c', 'b', 'a'], (id) => {
			const before = { c: 'b', b: 'a' }[id];
			if (before && !live.has(before)) {
				return Promise.reject(new ContentError(`Waits for ${before}`));
			}
			live.add(id);
			return Promise.resolve();
		});
		expect(result).toEqual({ done: ['a', 'b', 'c'], failed: [] });
	});

	it('passes on real failures', async () => {
		const failure = new Error('The database is gone');
		await expect(changeEach(['a'], () => Promise.reject(failure))).rejects.toBe(failure);
	});
});
