import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toDay } from './days.js';
import { defineCollection } from './definitions.js';
import { bool, date, image, number, richText, select, text } from './fields.js';
import {
	createFilter,
	findConditions,
	findFilterField,
	findFilterFields,
	getFilterLabel,
	isIncomplete,
	readFilters,
	resolveFilters,
	type ListFilter
} from './filters.js';
import { relation } from './relations.js';

const events = defineCollection({
	name: 'events',
	label: 'Events',
	fields: {
		name: text(),
		kind: select(['talk', 'party']),
		day: date(),
		seats: number(),
		open: bool(),
		photo: image(),
		body: richText()
	}
});

beforeEach(() => {
	vi.useFakeTimers({ now: new Date('2026-05-31T23:30:00Z') });
});
afterEach(() => {
	vi.useRealTimers();
});

it('knows which day it is somewhere', () => {
	expect(toDay(new Date())).toBe('2026-05-31');
	expect(toDay(new Date(), 'Europe/Warsaw')).toBe('2026-06-01');
	expect(() => toDay(new Date(), 'Nowhere')).toThrow(RangeError);
});

it('only offers what fits the field and the page', () => {
	expect(findFilterFields(events)).toEqual(['name', 'kind', 'day', 'seats', 'open', 'photo']);
	expect(findConditions(events, 'kind')).toEqual(['is', 'not']);
	expect(findConditions(events, 'kind', events)).toContain('same');
	expect(createFilter('kind', events.fields.kind, 'is').value).toBe('talk');
	expect(createFilter('open', events.fields.open, 'on')).toEqual({ field: 'open', is: 'on' });
});

describe('readFilters', () => {
	const read = (filter: unknown, shown?: typeof events) => readFilters(events, shown, [filter]);

	it('keeps what works', () => {
		for (const filter of [
			{ field: 'kind', is: 'not', value: 'party' },
			{ field: 'seats', is: 'min', value: 5 },
			{ field: 'seats', is: 'min', value: null },
			{ field: 'day', is: 'upcoming' }
		]) {
			expect(read(filter)).toEqual([filter]);
		}
	});

	it('leaves out what no longer works', () => {
		for (const filter of [
			{ field: 'gone', is: 'is', value: 'x' },
			{ field: 'toString', is: 'is', value: 'x' },
			{ field: 'kind', is: 'is', value: 'removed' },
			{ field: 'kind', is: 'same' },
			{ field: 'seats', is: 'contains', value: 'x' },
			'broken'
		]) {
			expect(read(filter)).toEqual([]);
		}
		expect(read({ field: 'kind', is: 'same' }, events)).toHaveLength(1);
		expect(readFilters(events, undefined, 'broken')).toEqual([]);
	});
});

describe('resolveFilters', () => {
	const resolve = (filter: ListFilter, current?: Record<string, unknown>, timeZone?: string) =>
		resolveFilters({ timeZone }, events, [filter], current && { id: 'a', data: current }).map(
			({ key, is, value }) => ({
				key,
				is,
				value
			})
		);

	it('fills in today', () => {
		expect(resolve({ field: 'day', is: 'upcoming' })).toEqual([
			{ key: 'day', is: 'from', value: '2026-05-31' }
		]);
		expect(resolve({ field: 'day', is: 'past' }, undefined, 'Europe/Warsaw')).toEqual([
			{ key: 'day', is: 'before', value: '2026-06-01' }
		]);
	});

	it('compares with the current item', () => {
		const same = (field: string) => ({ field, is: 'same' }) as const;
		expect(resolve(same('kind'), { kind: 'party' })).toMatchObject([{ is: 'is', value: 'party' }]);
		// Saved before it had the field, so it shows the first option.
		expect(resolve(same('kind'), {})).toMatchObject([{ is: 'is', value: 'talk' }]);
		expect(resolve(same('name'), { name: ' ' })).toMatchObject([{ is: 'never' }]);
	});

	it('ignores what is not filled in yet', () => {
		const empty: ListFilter = { field: 'name', is: 'contains', value: ' ' };
		expect(isIncomplete(empty)).toBe(true);
		expect(isIncomplete({ field: 'seats', is: 'min', value: 0 })).toBe(false);
		expect(resolve(empty)).toEqual([]);
	});
});

describe('relations of related items', () => {
	const ID = '0b9f6f0e-1111-4222-8333-444455556666';
	const sections = defineCollection({
		name: 'sections',
		label: 'Sections',
		fields: { name: text() }
	});
	const topics = defineCollection({
		name: 'topics',
		label: 'Topics',
		fields: { name: text(), section: relation(sections), parent: relation('self') }
	});
	const lessons = defineCollection({
		name: 'lessons',
		label: 'Lessons',
		fields: {
			title: text(),
			topics: relation(topics, { many: true, label: 'About' }),
			next: relation('self')
		}
	});
	const books = defineCollection({
		name: 'books',
		label: 'Books',
		fields: { lesson: relation(lessons) }
	});

	it('are offered after the relation that leads to them', () => {
		expect(findFilterFields(lessons)).toEqual([
			'title',
			'topics',
			'topics.section',
			'topics.parent',
			'next'
		]);
		expect(findFilterFields(books)).toContain('lesson.topics.section');
		expect(getFilterLabel(books, 'lesson.topics.section')).toBe('Lesson: About: Section');
	});

	it('can be compared with an item, but not with those of the current one', () => {
		expect(findConditions(lessons, 'topics.section', lessons)).toEqual(['is', 'not']);
		expect(findConditions(lessons, 'topics.section', sections)).toEqual(['current', 'is', 'not']);
	});

	it.each(['topics.name', 'topics.gone', 'next.topics', 'title.x', 'topics.toString'])(
		'leave out "%s"',
		(field) => {
			expect(findFilterField(lessons, field)).toBeUndefined();
			expect(readFilters(lessons, undefined, [{ field, is: 'is', value: ID }])).toEqual([]);
		}
	);

	it('say which relations to follow', () => {
		const saved: ListFilter = { field: 'lesson.topics.section', is: 'is', value: ID };
		expect(readFilters(books, undefined, [saved])).toEqual([saved]);
		expect(resolveFilters({}, books, [saved], undefined)).toMatchObject([
			{ key: 'section', is: 'is', value: ID, through: [{ key: 'lesson' }, { key: 'topics' }] }
		]);
	});

	it('can be the item that the page shows', () => {
		const current: ListFilter = { field: 'topics.section', is: 'current' };
		expect(resolveFilters({}, lessons, [current], { id: ID, data: {} })).toMatchObject([
			{ is: 'is', value: ID, through: [{ key: 'topics' }] }
		]);
		expect(resolveFilters({}, lessons, [current], undefined)).toMatchObject([{ is: 'never' }]);
	});
});
