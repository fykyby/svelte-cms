import { describe, expect, it } from 'vitest';
import { defineCollection } from './definitions.js';
import { array, bool, date, link, number, richText, select, text } from './fields.js';
import {
	describeColumn,
	findColumnIds,
	findColumns,
	findListFilters,
	getColumnLabel,
	getColumnSort,
	getDefaultColumns,
	NONE,
	readColumns,
	readItemListQuery,
	resolveListFilters,
	writeItemListQuery
} from './item-lists.js';
import { relation } from './relations.js';

const NEWS = '7b7bd4b4-7dd0-4c5e-9d5e-0a8d7f3b1c11';
const WEB = '9c2f1b34-51de-4b5a-9f3e-6f7f1f1a2b33';

const topics = defineCollection({ name: 'topics', label: 'Topics', fields: { name: text() } });
const fields = {
	title: text(),
	category: relation(topics),
	tags: relation(topics, { many: true, label: 'Labels' }),
	kind: select(['talk', 'party']),
	open: bool(),
	day: date(),
	seats: number(),
	body: richText(),
	guests: array({ topic: relation(topics) })
};
const events = defineCollection({ name: 'events', label: 'Events', fields });

const read = (search: string) => readItemListQuery(new URL(`http://site.test/${search}`));

describe('the address of a list', () => {
	it('has the status and filters', () => {
		const query = {
			search: 'a & b',
			page: 3,
			status: 'draft' as const,
			filters: { category: NEWS, 'guests.topic': WEB }
		};
		expect(writeItemListQuery(query)).toBe(
			`?search=a%20%26%20b&page=3&status=draft&filter.category=${NEWS}&filter.guests.topic=${WEB}`
		);
		expect(read(writeItemListQuery(query))).toEqual(query);
	});

	it('can be anything', () => {
		expect(read('?status=gone&filter.=x&filter.kind=&utm_source=mail')).toEqual({
			search: '',
			page: 1,
			filters: {}
		});
		expect(writeItemListQuery({ search: '', page: 1, filters: {} })).toBe('');
	});
});

describe('filters', () => {
	it('are for choices, switches and relations, also in lists', () => {
		expect(findListFilters(events).map(({ path, label }) => [path, label])).toEqual([
			['category', 'Category'],
			['tags', 'Labels'],
			['kind', 'Kind'],
			['open', 'Open'],
			['guests.topic', 'Guests: Topic']
		]);
	});

	it('leave out what does not fit the field', () => {
		const resolve = (filters: Record<string, string>) => resolveListFilters(events, filters);
		expect(
			resolve({ category: NEWS, tags: NONE, kind: 'party', open: 'false', 'guests.topic': WEB })
		).toMatchObject([
			{ key: 'category', is: 'is', value: NEWS },
			{ empty: 'tags' },
			{ key: 'kind', is: 'is', value: 'party' },
			{ key: 'open', is: 'off' },
			{ key: 'guests.topic', is: 'is', value: WEB }
		]);
		expect(
			resolve({ category: 'news', kind: 'gone', open: 'x', title: 'a', 'guests.topic': NONE })
		).toEqual([]);
	});
});

describe('columns', () => {
	it('are short fields besides the title', () => {
		expect(findColumns(events)).toEqual([
			'slug',
			'category',
			'tags',
			'kind',
			'open',
			'day',
			'seats',
			'createdAt',
			'updatedAt'
		]);
		expect(getDefaultColumns(events)).toEqual([
			'slug',
			'category',
			'tags',
			'createdAt',
			'updatedAt'
		]);
		const own = defineCollection({ name: 'x', label: 'X', fields, columns: ['day', 'kind'] });
		expect(getDefaultColumns(own)).toEqual(['kind', 'day']);
	});

	it('can be sorted by, apart from links', () => {
		const own = defineCollection({
			name: 'x',
			label: 'X',
			fields: { title: text(), status: select(['a', 'b']), website: link() }
		});
		expect(findColumns(own).map((key) => getColumnSort(own, key))).toEqual([
			'slug',
			'field.status',
			undefined,
			'created',
			'updated'
		]);
	});

	it('show values as text, and items by their title', () => {
		const keys = ['slug', 'category', 'tags', 'kind', 'open', 'day', 'seats'];
		const data = { category: NEWS, tags: [WEB, NEWS], day: '2026-05-31', seats: 1500 };
		expect(findColumnIds(events, keys, data)).toEqual([NEWS, WEB, NEWS]);

		// The item with the other id was deleted.
		const values = readColumns(events, keys, data, new Map([[NEWS, 'News']]));
		expect(values.tags).toEqual([{ id: NEWS, title: 'News' }]);
		const describe = (key: keyof typeof fields) =>
			describeColumn(events.fields[key], values[key], 'en');
		expect(
			['category', 'kind', 'open', 'day', 'seats'].map((key) => describe(key as 'kind'))
		).toEqual(['News', 'Talk', 'No', '2026-05-31', '1,500']);
		expect(describeColumn(fields.seats, null)).toBe('');
	});

	it('are empty until their values have loaded', () => {
		for (const field of Object.values(fields)) {
			expect(describeColumn(field, undefined)).toBe('');
		}
	});
});

it('names the column of the slug after what fills it in', () => {
	const options = { name: 'jobs', label: 'Jobs', fields: { name: text() } };
	expect(getColumnLabel(defineCollection(options), 'slug')).toBe('Slug');
	expect(getColumnLabel(defineCollection({ ...options, slug: 'id' }), 'slug')).toBe('ID');
});
