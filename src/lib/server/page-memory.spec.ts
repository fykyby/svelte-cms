import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPageMemory } from './page-memory.js';

const MINUTE = 60_000;
const page = (size = 1000) => ({ body: new Uint8Array(size), headers: [] });

afterEach(() => vi.useRealTimers());

describe('createPageMemory', () => {
	it('returns a page until the content changes', () => {
		const memory = createPageMemory(100_000);
		const about = page();
		memory.keep('/about', 1, about);
		expect(memory.find('/about', 1, MINUTE)?.body).toBe(about.body);
		expect(memory.find('/', 1, MINUTE)).toBeUndefined();

		expect(memory.find('/', 2, MINUTE)).toBeUndefined();
		expect(memory.getInfo(2)).toEqual({ entries: 0, bytes: 0 });
	});

	it('ignores requests that started with an older version', () => {
		const memory = createPageMemory(100_000);
		memory.keep('/about', 2, page());
		memory.keep('/late', 1, page());
		expect(memory.find('/about', 1, MINUTE)).toBeUndefined();
		expect(memory.find('/late', 2, MINUTE)).toBeUndefined();
		expect(memory.find('/about', 2, MINUTE)).toBeDefined();
	});

	it('forgets pages that are too old', () => {
		vi.useFakeTimers();
		const memory = createPageMemory(100_000);
		memory.keep('/about', 1, page());
		vi.advanceTimersByTime(MINUTE - 1);
		expect(memory.find('/about', 1, MINUTE)).toBeDefined();
		// Being used doesn't make it newer.
		vi.advanceTimersByTime(1);
		expect(memory.find('/about', 1, MINUTE)).toBeUndefined();
		expect(memory.getInfo(1)).toEqual({ entries: 0, bytes: 0 });
	});

	it('drops what was not used for the longest time once it is full', () => {
		const memory = createPageMemory(10_000);
		for (const key of ['/a', '/b', '/c']) memory.keep(key, 1, page());
		memory.find('/a', 1, MINUTE);
		memory.keep('/d', 1, page());
		expect(memory.find('/b', 1, MINUTE)).toBeUndefined();
		for (const key of ['/a', '/c', '/d']) expect(memory.find(key, 1, MINUTE)).toBeDefined();
		expect(memory.getInfo(1).bytes).toBeLessThanOrEqual(10_000);
	});

	it('counts a page that is made again once, and leaves out one that is too large', () => {
		const memory = createPageMemory(10_000);
		memory.keep('/a', 1, page());
		const { bytes } = memory.getInfo(1);
		memory.keep('/a', 1, page());
		memory.keep('/large', 1, page(20_000));
		expect(memory.getInfo(1)).toEqual({ entries: 1, bytes });
	});
});
