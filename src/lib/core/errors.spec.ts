import { describe, expect, it } from 'vitest';
import { describeError } from './errors.js';

describe('describeError', () => {
	it.each([
		[403, "You can't open this page"],
		[404, 'Page not found'],
		[410, 'This page is gone'],
		[400, "This didn't work"],
		[500, 'Something went wrong'],
		[503, 'Something went wrong']
	])('has a title for %i', (status, title) => {
		expect(describeError(status).title).toBe(title);
	});
});
