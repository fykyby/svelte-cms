import { describe, expect, it, vi } from 'vitest';
import { defineConfig } from './config.js';
import { bool, date, number, select, time, type Field } from './fields.js';
import { applyFormat, defineFormat, getFormats } from './formats.js';

const show = (name: string, field: Field, value: unknown, locale?: string) => {
	const format = getFormats({ locale }).find((format) => format.name === name);
	if (!format) throw new Error(`No format named ${name}`);
	return applyFormat(format, field, value);
};

describe('built-in formats', () => {
	it('show values in the language of the site', () => {
		expect(show('date-long', date(), '2026-01-15')).toBe('January 15, 2026');
		expect(show('date-long', date(), '2026-01-15', 'pl')).toBe('15 stycznia 2026');
		expect(show('date-month', date(), '2026-01-31')).toBe('January 2026');
		expect(show('time', time(), '09:30')).toMatch(/^9:30\sAM$/);
		expect(show('number', number(), 1234.5)).toBe('1,234.5');
		expect(show('option', select(['big-news', 'other']), 'big-news')).toBe('Big news');
	});

	it('show nothing for what is empty or broken', () => {
		expect(show('date-long', date(), '')).toBe('');
		expect(show('date-long', date(), 'yesterday')).toBe('');
		expect(show('number', number(), null)).toBe('');
	});
});

describe('defineFormat', () => {
	it('gets the value of the field', () => {
		const yesNo = defineFormat({
			name: 'yes-no',
			label: 'Yes or no',
			kind: 'bool',
			show: (value) => (value ? 'Yes' : 'No')
		});
		expect(applyFormat(yesNo, bool(), true)).toBe('Yes');
		expect(applyFormat(yesNo, bool(), undefined)).toBe('No');
	});

	it('never breaks a page', () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const broken = defineFormat({
			name: 'broken',
			label: 'Broken',
			kind: 'number',
			show: () => {
				throw new Error('Oops');
			}
		});
		expect(applyFormat(broken, number(), 1)).toBe('');
		expect(log).toHaveBeenCalledOnce();
		log.mockRestore();
	});

	it('needs a name of its own', () => {
		const time = defineFormat({ name: 'time', label: 'Time', kind: 'time', show: String });
		expect(() => defineConfig({ blocks: [], layouts: [], formats: [time] })).toThrow(
			'two formats are named "time"'
		);
	});
});
