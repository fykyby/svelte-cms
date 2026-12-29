import { describe, expect, it } from 'vitest';
import { describeSizes, shareRow } from './image-sizes.js';

describe('describeSizes', () => {
	it('is the width of the text, or of a smaller window', () => {
		expect(describeSizes({ width: 688 })).toBe('(min-width: 688px) 688px, 100vw');
		expect(describeSizes({ width: undefined })).toBe('100vw');
	});

	it('is a part of that in a row, unless the images are below each other', () => {
		expect(describeSizes({ width: 688, share: 0.5 })).toBe(
			'(min-width: 688px) 344px, (min-width: 640px) 50vw, 100vw'
		);
		expect(describeSizes({ width: 500, share: 0.5 })).toBe(
			'(min-width: 640px) 250px, (min-width: 640px) 50vw, 100vw'
		);
		expect(describeSizes({ width: undefined, share: 0.25 })).toBe('(min-width: 640px) 25vw, 100vw');
	});
});

describe('shareRow', () => {
	it('gives wide images more', () => {
		expect(
			shareRow([
				{ width: 400, height: 400 },
				{ width: 900, height: 300 }
			])
		).toEqual([0.25, 0.75]);
	});
});
