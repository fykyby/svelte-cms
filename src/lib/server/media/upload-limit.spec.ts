import { describe, expect, it } from 'vitest';
import { readUploadLimit } from './upload-limit.js';

describe('readUploadLimit', () => {
	it.each([
		[undefined, 100 * 1024 * 1024],
		[2048, 2048],
		['2048', 2048],
		['512K', 512 * 1024],
		['1.5m', 1.5 * 1024 * 1024],
		[' 1G ', 1024 ** 3]
	])('reads %j', (value, bytes) => {
		expect(readUploadLimit(value)).toBe(bytes);
	});

	it.each(['', '0', '-5M', '20MB', 'lots', '2G', Infinity, NaN])('refuses %j', (value) => {
		expect(() => readUploadLimit(value)).toThrow('maxUploadSize');
	});
});
