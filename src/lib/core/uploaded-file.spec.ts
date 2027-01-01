import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { uploadedFile } from './uploaded-file.js';

const accepts = (value: unknown) => v.is(uploadedFile(), value);

describe('uploadedFile', () => {
	it('accepts a file', () => {
		expect(accepts(new File(['text'], 'a.txt'))).toBe(true);
	});

	it('accepts what SvelteKit makes of an upload', () => {
		const upload = new Proxy(
			{ name: 'a.txt', size: 4, type: 'text/plain' },
			{ getPrototypeOf: () => File.prototype }
		);
		expect(accepts(upload)).toBe(true);
	});

	it('refuses everything else', () => {
		for (const value of [
			undefined,
			null,
			'a.txt',
			{},
			{ name: 'a.txt', size: 4 },
			new Blob(['a'])
		]) {
			expect(accepts(value)).toBe(false);
		}
	});

	it('says what is wrong', () => {
		const { issues } = v.safeParse(uploadedFile('Add a photo'), 'a.txt');
		expect(issues?.[0].message).toBe('Add a photo');
	});
});
