import { expect, it } from 'vitest';
import { createLimiter } from './limiter.js';

it('counts each key for itself, and starts again once the time is over', () => {
	let time = 0;
	const limiter = createLimiter(() => time);
	const limit = { max: 2, minutes: 10 };

	expect([1, 2, 3].map(() => limiter.allow('ada', limit))).toEqual([true, true, false]);
	expect(limiter.allow('eve', limit)).toBe(true);
	time = 10 * 60_000 - 1;
	expect(limiter.allow('ada', limit)).toBe(false);
	time += 1;
	expect(limiter.allow('ada', limit)).toBe(true);
});
