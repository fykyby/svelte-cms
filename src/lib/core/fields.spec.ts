import * as v from 'valibot';
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
	array,
	fieldsSchema,
	link,
	readFields,
	select,
	text,
	textarea,
	type FieldValues
} from './fields.js';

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
		expect(link().read(value)).toBe('');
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
