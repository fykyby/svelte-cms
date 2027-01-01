import { describe, expect, it } from 'vitest';
import { defineCollection } from './definitions.js';
import { bool, date, number, select, text, textarea } from './fields.js';
import type { ItemsQuery } from './items.js';
import {
	applyListParams,
	changeListParams,
	findVisitorSorts,
	getSortLabel,
	getVisitorControls,
	readListParams,
	readVisitorOptions
} from './visitors.js';

const posts = defineCollection({
	name: 'posts',
	label: 'Posts',
	fields: {
		title: text(),
		intro: textarea(),
		category: select(['guides', 'news']),
		featured: bool(),
		date: date(),
		price: number(),
		// Means something else in the address.
		sort: bool()
	}
});
const options = {
	filters: ['category', 'featured'],
	sort: ['title', '-date'],
	search: ['title', 'intro']
};
const query: ItemsQuery = {
	collection: posts,
	fields: {},
	perPage: 6,
	paginated: true,
	orderBy: 'date',
	order: 'desc',
	filters: []
};

describe('readVisitorOptions', () => {
	it('keeps what works', () => {
		expect(readVisitorOptions(posts, options)).toEqual(options);
	});

	it('reads an order that was saved as when items went live', () => {
		expect(readVisitorOptions(posts, { sort: ['-publishedAt'] })?.sort).toEqual(['-createdAt']);
	});

	it('leaves out what no longer works', () => {
		const saved = { filters: ['gone', 'title', 'sort', 'category'], sort: ['-gone'], search: 'x' };
		expect(readVisitorOptions(posts, saved)).toEqual({
			filters: ['category'],
			sort: [],
			search: []
		});
		expect(readVisitorOptions(posts, { filters: ['gone'] })).toBeUndefined();
		expect(readVisitorOptions(posts, undefined)).toBeUndefined();
	});
});

it('names the orders', () => {
	expect(findVisitorSorts(posts).slice(0, 4)).toEqual([
		'-createdAt',
		'createdAt',
		'-updatedAt',
		'updatedAt'
	]);
	expect(getSortLabel(posts, '-updatedAt')).toBe('Updated: newest first');
	expect(getSortLabel(posts, 'title')).toBe('Title: A to Z');
	expect(getSortLabel(posts, 'price')).toBe('Price: lowest first');
});

it('reads only what a list could use from the address', () => {
	const url = new URL('http://site.test/?category=news&utm_source=x&page=2&search=%20&sort=title');
	expect(readListParams({ collections: [posts] }, url)).toEqual({
		category: 'news',
		sort: 'title'
	});
});

describe('applyListParams', () => {
	const apply = (params: Record<string, string>) => applyListParams(query, options, params);

	it('filters, sorts and searches', () => {
		const filters = [{ key: 'price', field: posts.fields.price, is: 'min' as const, value: 1 }];
		const params = { category: 'news', featured: 'true', sort: 'title', search: 'svelte' };
		expect(applyListParams({ ...query, filters }, options, params)).toMatchObject({
			filters: [
				{ key: 'price', is: 'min' },
				{ key: 'category', is: 'is', value: 'news' },
				{ key: 'featured', is: 'on' }
			],
			orderBy: 'title',
			order: 'asc',
			search: { text: 'svelte', keys: ['title', 'intro'] }
		});
	});

	it('ignores what is unknown or not allowed', () => {
		expect(apply({ category: 'gone', featured: 'yes', sort: 'price', title: 'x' })).toEqual(query);
		expect(
			applyListParams(
				query,
				{ filters: [], sort: [], search: [] },
				{ category: 'news', search: 'x' }
			)
		).toEqual(query);
	});

	it('sorts by dates that every item has', () => {
		const sort = ['createdAt', '-updatedAt'];
		expect(applyListParams(query, { ...options, sort }, { sort: 'createdAt' })).toMatchObject({
			orderBy: undefined,
			order: 'asc'
		});
		expect(applyListParams(query, { ...options, sort }, { sort: '-updatedAt' })).toMatchObject({
			orderBy: 'updatedAt',
			order: 'desc'
		});
	});
});

describe('getVisitorControls', () => {
	it('says what is chosen', () => {
		const controls = getVisitorControls(posts, options, query, { category: 'news', sort: 'title' });
		expect(controls.filters).toEqual([
			{
				name: 'category',
				label: 'Category',
				kind: 'choice',
				value: 'news',
				options: [
					{ value: 'guides', label: 'Guides', active: false },
					{ value: 'news', label: 'News', active: true }
				]
			},
			{
				name: 'featured',
				label: 'Featured',
				kind: 'switch',
				value: undefined,
				options: [{ value: 'true', label: 'Featured', active: false }]
			}
		]);
		expect(controls.sort?.options).toEqual([
			{ order: '-date', value: undefined, label: 'Date: newest first', active: false },
			{ order: 'title', value: 'title', label: 'Title: A to Z', active: true }
		]);
		expect(controls.search).toEqual({ value: '' });
	});

	it('keeps the two orders of a field next to each other, and starts with those of the list', () => {
		const list = (sort: string[], start: Pick<ItemsQuery, 'orderBy' | 'order'>) =>
			getVisitorControls(posts, { ...options, sort }, start, {}).sort?.options.map(
				({ order }) => order
			);
		const sort = ['title', '-date', 'date'];

		expect(list(sort, { orderBy: 'date', order: 'desc' })).toEqual(['-date', 'date', 'title']);
		expect(list(sort, { orderBy: 'date', order: 'asc' })).toEqual(['-date', 'date', 'title']);
		expect(list(['-date', '-title', 'date'], { orderBy: 'title', order: 'asc' })).toEqual([
			'title',
			'-title',
			'-date',
			'date'
		]);
	});

	it('always offers the order that the list starts with', () => {
		const start = { orderBy: 'price', order: 'asc' } as const;
		const { sort } = getVisitorControls(posts, { ...options, sort: ['title'] }, start, {});
		expect(sort?.options.map(({ order, active }) => [order, active])).toEqual([
			['price', true],
			['title', false]
		]);
		// One order is no choice.
		const same = { ...options, sort: ['price'], search: [] };
		expect(getVisitorControls(posts, same, start, {})).toMatchObject({
			sort: undefined,
			search: undefined
		});
	});
});

it('changes an address, and goes back to its first page', () => {
	const change = (search: string, changes: Record<string, string | number | undefined>) =>
		changeListParams({ pathname: '/posts', search }, changes);

	expect(change('?category=news&page=3', { sort: 'title' })).toBe(
		'/posts?category=news&sort=title'
	);
	expect(change('?category=news', { page: 2 })).toBe('/posts?category=news&page=2');
	expect(change('?category=news&page=2', { page: 1 })).toBe('/posts?category=news');
	expect(change('?category=news', { category: undefined })).toBe('/posts');
	expect(change('', { search: 'a & b' })).toBe('/posts?search=a+%26+b');
});
