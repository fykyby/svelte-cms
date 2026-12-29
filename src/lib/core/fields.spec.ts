import * as v from 'valibot';
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
	array,
	fieldsSchema,
	file,
	findMediaIds,
	image,
	link,
	readFields,
	select,
	showFields,
	text,
	textarea,
	type FieldValues,
	type StoredValues
} from './fields.js';
import type { CmsFile, CmsImage } from './media.js';

const fields = {
	title: text({ required: true }),
	description: textarea(),
	variant: select(['default', 'split']),
	buttons: array({ label: text({ required: true }), href: link() })
};

const isValid = (data: unknown) => v.safeParse(fieldsSchema(fields), data).success;

describe('field types', () => {
	it('come from the definitions', () => {
		type Values = FieldValues<typeof fields>;

		expectTypeOf<Values['title']>().toEqualTypeOf<string>();
		expectTypeOf<Values['variant']>().toEqualTypeOf<'default' | 'split'>();
		expectTypeOf<Values['buttons'][number]['href']>().toEqualTypeOf<string>();
		expect(Object.keys(readFields(fields, {}))).toEqual(Object.keys(fields));
	});
});

describe('fieldsSchema', () => {
	it('fills in optional fields', () => {
		expect(v.parse(fieldsSchema(fields), { title: 'Hi' })).toEqual({
			title: 'Hi',
			description: '',
			variant: 'default',
			buttons: []
		});
	});

	it.each([
		['a missing required field', {}],
		['a blank required field', { title: '  ' }],
		['a wrong type', { title: 1 }],
		['an unknown option', { title: 'Hi', variant: 'other' }],
		['an unknown field', { title: 'Hi', titel: 'Hi' }],
		['an invalid list item', { title: 'Hi', buttons: [{ label: '' }] }]
	])('refuses %s', (_, data) => {
		expect(isValid(data)).toBe(false);
	});
});

describe('link', () => {
	const accepts = (value: string) => v.safeParse(link().schema, value).success;

	it.each(['', '/about', '#top', '?page=2', 'https://example.com', 'mailto:a@example.com'])(
		'accepts "%s"',
		(value) => {
			expect(accepts(value)).toBe(true);
			expect(link().read(value)).toBe(value);
		}
	);

	it.each([
		'javascript:alert(1)',
		' javascript:alert(1)',
		'JavaScript:alert(1)',
		'data:text/html,x'
	])('refuses "%s"', (value) => {
		expect(accepts(value)).toBe(false);
		// It stays in drafts, to be corrected, but components never get it.
		expect(link().read(value)).toBe(value);
		expect(link().show(value, new Map())).toBe('');
	});
});

describe('readFields', () => {
	it('replaces anything unusable with defaults', () => {
		const defaults = { title: '', description: '', variant: 'default', buttons: [] };

		for (const data of [undefined, null, 'text', [], { title: 1, variant: 'gone', buttons: 'x' }]) {
			expect(readFields(fields, data)).toEqual(defaults);
		}
	});

	it('drops removed fields and repairs list items', () => {
		expect(
			readFields(fields, { title: 'Hi', removed: true, buttons: [{ label: 'Go', old: 1 }, null] })
		).toEqual({
			title: 'Hi',
			description: '',
			variant: 'default',
			buttons: [
				{ label: 'Go', href: '' },
				{ label: '', href: '' }
			]
		});
	});

	it('ignores inherited properties', () => {
		expect(readFields({ constructor: text() }, {})).toEqual({ constructor: '' });
	});
});

describe('image', () => {
	const A = '0b9f6f0e-6a53-4b6c-9d0a-0f4b7a3e2c11';
	const B = '7c1de0b2-52a4-4f0f-8a55-3d1f6d2f9b22';
	const picture: CmsImage = { src: '/a.webp', srcset: '', width: 2, height: 1, alt: 'A' };
	const stored: CmsFile = {
		url: '/a.webp',
		name: 'A',
		type: 'image/webp',
		size: 9,
		image: picture
	};
	const report: CmsFile = { url: '/b.pdf', name: 'B.pdf', type: 'application/pdf', size: 5 };
	const gallery = { cover: image(), items: array({ photo: image(), title: text() }) };

	it('is saved as an id, and shown as the attributes of an image', () => {
		expectTypeOf<StoredValues<typeof gallery>['cover']>().toEqualTypeOf<string>();
		expectTypeOf<FieldValues<typeof gallery>['cover']>().toEqualTypeOf<CmsImage | undefined>();

		const data = { cover: A, items: [{ photo: B, title: 'Gone' }, { photo: A }] };
		expect(readFields(gallery, data).cover).toBe(A);
		expect(showFields(gallery, data, new Map([[A, stored]]))).toEqual({
			cover: picture,
			items: [
				{ photo: undefined, title: 'Gone' },
				{ photo: picture, title: '' }
			]
		});
	});

	it('ignores files that are not images, which a file field shows', () => {
		const fields = { cover: image(), download: file() };
		expectTypeOf<FieldValues<typeof fields>['download']>().toEqualTypeOf<CmsFile | undefined>();

		const files = new Map([
			[A, stored],
			[B, report]
		]);
		expect(showFields(fields, { cover: B, download: B }, files)).toEqual({ download: report });
		expect(showFields(fields, { download: A }, files).download).toBe(stored);
		expect(findMediaIds(fields, { cover: A, download: B })).toEqual([A, B]);
	});

	it('finds every image, in lists too', () => {
		const data = { cover: A, items: [{ photo: B }, { photo: '' }, 'nonsense', {}] };
		expect(findMediaIds(gallery, data)).toEqual([A, B]);
		expect(findMediaIds(gallery, undefined)).toEqual([]);
	});

	it('only accepts an id, and nothing if it is optional', () => {
		const accepts = (field: ReturnType<typeof image>, value: unknown) =>
			v.safeParse(fieldsSchema({ field }), { field: value }).success;

		expect(accepts(image(), A)).toBe(true);
		expect(accepts(image(), '')).toBe(true);
		expect(accepts(image(), '/a.webp')).toBe(false);
		expect(accepts(image({ required: true }), '')).toBe(false);
	});
});
