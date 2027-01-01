import type { Component } from 'svelte';
import { describe, expect, it } from 'vitest';
import { block, defineConfig, layout } from './config.js';
import {
	connectField,
	connectList,
	findConnectedLists,
	findConnectionIssues,
	findInConnections,
	matchConnections,
	readConnections,
	showsDirectly
} from './connections.js';
import {
	findPageLists,
	readDraftBlocks,
	readPage,
	validatePage,
	type PageInput
} from './content.js';
import { defineBlock, defineCollection, defineLayout } from './definitions.js';
import {
	array,
	date,
	findMediaIds,
	image,
	link,
	number,
	select,
	text,
	textarea
} from './fields.js';
import { defineFormat } from './formats.js';
import type { ItemList, LiveItem } from './items.js';

const posts = defineCollection({
	name: 'posts',
	label: 'Posts',
	fields: { title: text(), excerpt: textarea(), date: date(), website: link(), price: number() }
});
const hero = defineBlock({
	name: 'hero',
	label: 'Hero',
	fields: { title: text({ required: true }), note: text({ required: true }), href: link() }
});
const cards = defineBlock({
	name: 'cards',
	label: 'Cards',
	fields: {
		some: array({ title: text({ required: true }), day: text(), href: link() }, { max: 4 }),
		all: array({ title: text() }, { paginate: true })
	}
});
const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
const config = defineConfig({
	blocks: [block(hero, component), block(cards, component)],
	layouts: [layout(defineLayout({ name: 'main', label: 'Main', fields: {} }), component)],
	collections: [posts],
	formats: [
		defineFormat({ name: 'price', label: 'Price', kind: 'number', show: (value) => `$${value}` })
	]
});

const input = (
	data: Record<string, unknown>,
	connections?: Record<string, unknown>
): PageInput => ({
	title: 'Posts',
	layout: 'main',
	blocks: [{ id: '1', type: 'hero', data, connections }]
});
const item = (data: Record<string, unknown>): LiveItem => ({
	id: 'a',
	slug: 'hello',
	url: '/posts/hello',
	publishedAt: new Date(0),
	createdAt: new Date(0),
	updatedAt: new Date(0),
	data
});

describe('showsDirectly', () => {
	it('needs the same kind of value', () => {
		expect(showsDirectly(text(), textarea())).toBe(true);
		expect(showsDirectly(image(), image())).toBe(true);
		expect(showsDirectly(text(), date())).toBe(false);
		expect(showsDirectly(link(), text())).toBe(false);
	});

	it('leaves out lists and choices', () => {
		expect(showsDirectly(array({ a: text() }), array({ a: text() }))).toBe(false);
		expect(showsDirectly(select(['a']), select(['a']))).toBe(false);
	});
});

it('connects fields with the same name', () => {
	expect(matchConnections(config, hero.fields, posts)).toEqual({ title: { from: 'title' } });
	// Text shows other values in the first format there is.
	expect(matchConnections(config, { date: text(), price: text() }, posts)).toEqual({
		date: { from: 'date', format: 'date-long' },
		price: { from: 'price', format: 'number' }
	});
	expect(matchConnections(config, { title: date() }, posts)).toEqual({});
});

it('shows when an item was created where it once showed when it went live', () => {
	expect(readConnections(config, { day: date() }, posts, { day: { from: 'publishedAt' } })).toEqual(
		{ day: { from: 'createdAt' } }
	);
});

it('drops connections that no longer work', () => {
	const saved = { title: 'excerpt', note: 'removed', href: 'title', gone: 'title' };
	const read = (value: unknown, collection: typeof posts | undefined = posts) =>
		readConnections(config, hero.fields, collection, value);
	expect(read(saved)).toEqual({ title: { from: 'excerpt' } });
	expect(readConnections(config, hero.fields, undefined, saved)).toEqual({});
	expect(read('broken')).toEqual({});
	expect(read({ title: { from: 'price', format: 'price' } })).toEqual({
		title: { from: 'price', format: 'price' }
	});
	for (const format of [undefined, 'removed', 'date-long']) {
		expect(read({ title: { from: 'price', format } })).toEqual({});
	}
	expect(connectField(config, text(), posts, 'toString')).toBeUndefined();
});

describe('pages', () => {
	it('only ask for what is not connected', () => {
		const typed = input({ title: '', note: 'Typed' }, { title: 'title' });
		expect(validatePage(config, typed, [], 'posts').blocks).toEqual([
			{
				id: '1',
				type: 'hero',
				version: 1,
				data: { title: '', note: 'Typed', href: '' },
				connections: { title: { from: 'title' } }
			}
		]);
		expect(() => validatePage(config, typed)).toThrow('title: This field is required');
		expect(() => validatePage(config, input({}, { title: 'title' }), [], 'posts')).toThrow('note');
	});

	it('save no connections without a collection', () => {
		const [block] = readDraftBlocks(config, input({}, { title: 'title' }).blocks);
		expect(block).not.toHaveProperty('connections');
	});

	it('show the values of the item, by the rules of the block', () => {
		const connections = { title: 'title', note: 'excerpt', href: 'website' };
		const page = validatePage(config, input({}, connections), [], 'posts');
		const complete = {
			...page,
			blocks: page.blocks.flatMap((block) => ('shared' in block ? [] : [block]))
		};
		const show = (data: Record<string, unknown>) =>
			readPage(config, complete, undefined, undefined, {
				item: { ...item(data), collection: posts }
			}).blocks[0]?.data;

		expect(show({ title: 'Hello', excerpt: 'Short', website: '/more' })).toEqual({
			title: 'Hello',
			note: 'Short',
			href: '/more'
		});
		// Not everything in an older item has to be there, or allowed.
		expect(show({ title: 'Hello', website: 'javascript:alert(1)' })).toEqual({
			title: 'Hello',
			note: '',
			href: ''
		});
	});
});

describe('lists', () => {
	const connection = {
		collection: 'posts',
		fields: {
			title: { from: 'title' },
			day: { from: 'date', format: 'date-long' },
			href: { from: 'url' }
		},
		orderBy: 'price',
		order: 'asc',
		limit: 3
	};
	const cardsPage = (connections: Record<string, unknown>): PageInput => ({
		title: 'Cards',
		layout: 'main',
		blocks: [{ id: '1', type: 'cards', data: {}, connections }]
	});
	const read = (value: unknown) => readConnections(config, cards.fields, undefined, value);
	const hello = item({ title: 'Hello', date: '2026-01-15', excerpt: 'Not used' });
	const loaded: ItemList<LiveItem> = {
		items: [hello],
		total: 5,
		perPage: 1,
		page: 2,
		pageCount: 5
	};

	it('start with matching names, and a link to the item', () => {
		expect(connectList(config, cards.fields.some, posts)).toEqual({
			collection: 'posts',
			fields: { title: { from: 'title' }, href: { from: 'url' } },
			order: 'desc',
			limit: 4
		});
	});

	it('are read without what no longer works', () => {
		expect(read({ some: connection })).toEqual({ some: connection });
		expect(read({ some: { ...connection, collection: 'removed' } })).toEqual({});
		expect(
			read({ some: { collection: 'posts', fields: { gone: 'title' }, orderBy: 'x', limit: 999 } })
		).toEqual({ some: { collection: 'posts', fields: {}, order: 'desc', limit: 4 } });
	});

	it('need something for the fields that are required', () => {
		const incomplete = { some: { ...connection, fields: {} } };
		expect(findConnectionIssues(cards.fields, read(incomplete))).toHaveProperty(['some.title']);
		expect(() => validatePage(config, cardsPage(incomplete))).toThrow('some.title: Choose what');
		expect(() => validatePage(config, cardsPage({ some: connection }))).not.toThrow();
	});

	it('show the items, with pages only where the component asks for them', () => {
		const all = { collection: 'posts', fields: { title: 'title' }, limit: 1 };
		const { blocks, ...page } = validatePage(config, cardsPage({ some: connection, all }));
		const complete = {
			...page,
			blocks: blocks.flatMap((block) => ('shared' in block ? [] : [block]))
		};

		const queries = findPageLists(config, complete);
		expect([...queries]).toMatchObject([
			['1.some', { perPage: 3, paginated: false, orderBy: 'price', order: 'asc' }],
			['1.all', { perPage: 1, paginated: true, order: 'desc' }]
		]);
		// The rest isn't needed, so files in it aren't loaded either.
		expect(Object.keys(queries.get('1.some')?.fields ?? {})).toEqual(['title', 'date']);

		const lists = new Map([...queries.keys()].map((id) => [id, loaded]));
		expect(readPage(config, complete, undefined, undefined, { lists }).blocks[0]?.data).toEqual({
			some: [{ title: 'Hello', day: 'January 15, 2026', href: '/posts/hello' }],
			all: { ...loaded, items: [{ title: 'Hello' }] }
		});
		expect(readPage(config, complete, undefined).blocks[0]?.data).toMatchObject({ some: [] });
	});

	it('can be kept to a single page', () => {
		const single = { collection: 'posts', fields: {}, order: 'desc', limit: 3, singlePage: true };
		expect(read({ all: single })).toEqual({ all: single });
		const queries = findConnectedLists(config, cards.fields, { all: single });
		expect(queries.get('all')).toMatchObject({ perPage: 3, paginated: false });
		// Other lists never have more pages.
		expect(read({ some: single }).some).not.toHaveProperty('singlePage');
	});

	it('can have the same value for all items', () => {
		const fixed = { ...connection, fields: { title: { value: 'Read more' }, href: { value: 5 } } };
		const stored = read({ some: fixed });
		expect(stored).toMatchObject({
			some: { fields: { title: { value: 'Read more' }, href: { value: '' } } }
		});
		expect(findConnectionIssues(cards.fields, stored)).toEqual({});

		const wrong = { title: { value: ' ' }, href: { value: 'javascript:alert(1)' } };
		expect(
			findConnectionIssues(cards.fields, read({ some: { ...connection, fields: wrong } }))
		).toEqual({
			'some.title': ['This field is required'],
			'some.href': ['This value is not allowed']
		});

		const { blocks, ...page } = validatePage(config, cardsPage({ some: fixed }));
		const complete = { ...page, blocks: blocks.flatMap((b) => ('shared' in b ? [] : [b])) };
		const lists = new Map([['1.some', loaded]]);
		expect(
			readPage(config, complete, undefined, undefined, { lists }).blocks[0]?.data.some
		).toEqual([{ title: 'Read more', day: '', href: '' }]);
	});

	it('load the files that were chosen for all items', () => {
		const id = '7b7bd4b4-7dd0-4c5e-9d5e-0a8d7f3b1c11';
		const fields = { some: array({ photo: image(), title: text() }) };
		const chosen = { some: { collection: 'posts', fields: { photo: { value: id } } } };
		expect(findInConnections(config, fields, chosen, findMediaIds)).toEqual([id]);
	});

	it('can be filtered, and leave out the current item', () => {
		const filtered = {
			...connection,
			filters: [
				{ field: 'title', is: 'same' },
				{ field: 'price', is: 'max', value: 9 }
			],
			excludeCurrent: true
		};
		const current = { ...hello, collection: posts };
		const onItemPage = readConnections(config, cards.fields, posts, { some: filtered });
		expect(onItemPage).toEqual({ some: filtered });
		expect(
			findConnectedLists(config, cards.fields, onItemPage, { item: current }).get('some')
		).toMatchObject({
			filters: [
				{ key: 'title', is: 'is', value: 'Hello' },
				{ key: 'price', is: 'max', value: 9 }
			],
			exclude: 'a'
		});

		// Other pages have no current item.
		const { some } = read({ some: filtered });
		expect(some).toHaveProperty('filters', [filtered.filters[1]]);
		expect(some).not.toHaveProperty('excludeCurrent');

		const unfinished = { ...connection, filters: [{ field: 'price', is: 'min', value: null }] };
		expect(findConnectionIssues(cards.fields, read({ some: unfinished }))).toEqual({
			'some:filters.0': ['Enter a value']
		});
	});

	it('are on one page when they are typed', () => {
		expect(cards.fields.all.show([{ title: 'A' }, { title: 'B' }], new Map())).toEqual({
			items: [{ title: 'A' }, { title: 'B' }],
			total: 2,
			perPage: 2,
			page: 1,
			pageCount: 1
		});
	});
});
