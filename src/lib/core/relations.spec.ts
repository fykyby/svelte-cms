import type { Component } from 'svelte';
import * as v from 'valibot';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { block, defineConfig, layout } from './config.js';
import {
	connectList,
	findConnectedLists,
	findOptionCollections,
	findSources,
	matchConnections
} from './connections.js';
import { readPage, validateItem, type CompletePage } from './content.js';
import {
	defineBlock,
	defineCollection,
	defineLayout,
	type BlockProps,
	type CollectionItem
} from './definitions.js';
import { array, link, readFields, select, text } from './fields.js';
import { findConditions, readFilters, resolveFilters } from './filters.js';
import { items, type ItemList, type LiveItem, type RelatedItem } from './items.js';
import {
	changeRelation,
	findReferences,
	findRelations,
	findRelationSources,
	omitUnique,
	relation,
	toRelationPattern
} from './relations.js';
import { getSourceLabel } from './sources.js';
import { describeUsage } from './usage.js';
import { applyListParams, getVisitorControls } from './visitors.js';

const NEWS = '7b7bd4b4-7dd0-4c5e-9d5e-0a8d7f3b1c11';
const EVENTS = '2f1c9a52-3a53-4a0e-8f0d-3c1f6f0f7a22';
const TOPIC = '9c2f1b34-51de-4b5a-9f3e-6f7f1f1a2b33';

const topics = defineCollection({ name: 'topics', label: 'Topics', fields: { name: text() } });
const categories = defineCollection({
	name: 'categories',
	label: 'Categories',
	itemLabel: 'Category',
	fields: { name: text(), size: select(['big', 'small']), topic: relation(topics) }
});
const posts = defineCollection({
	name: 'posts',
	label: 'Posts',
	itemLabel: 'Post',
	fields: {
		title: text(),
		category: relation(categories),
		tags: array({ tag: relation(topics) })
	},
	page: ({ title, category }) => ({ title: [title, category?.name].filter(Boolean).join(' in ') })
});
const card = defineBlock({
	name: 'card',
	label: 'Card',
	fields: { title: text(), category: text(), size: text(), href: link() }
});
const cards = defineBlock({
	name: 'cards',
	label: 'Cards',
	fields: { cards: array({ title: text(), category: text(), href: link() }, { paginate: true }) }
});
const post = defineBlock({ name: 'post', label: 'Post', item: posts, fields: {} });
const latest = defineBlock({
	name: 'latest',
	label: 'Latest',
	fields: { posts: items(posts, { pick: ['category'], limit: 3 }) }
});

describe('omitUnique', () => {
	it('empties only the relations that can point to an item once, in lists too', () => {
		const fields = {
			title: text(),
			topic: relation(topics),
			only: relation(topics, { unique: true }),
			several: relation(topics, { many: true, unique: true }),
			rows: array({ name: text(), only: relation(topics, { unique: true }) })
		};
		const data = {
			title: 'Kept',
			topic: TOPIC,
			only: TOPIC,
			several: [TOPIC],
			rows: [{ name: 'Row', only: TOPIC }],
			gone: 1
		};

		expect(omitUnique(fields, data)).toEqual({
			title: 'Kept',
			topic: TOPIC,
			only: '',
			several: [],
			rows: [{ name: 'Row', only: '' }],
			gone: 1
		});
	});
});

const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
const main = layout(defineLayout({ name: 'main', label: 'Main', fields: {} }), component);
const config = defineConfig({
	blocks: [
		block(card, component),
		block(cards, component),
		block(post, component as unknown as Component<BlockProps<typeof post>>),
		block(latest, component as unknown as Component<BlockProps<typeof latest>>)
	],
	layouts: [main],
	collections: [posts, categories, topics]
});

const day = new Date('2026-05-31');
const dates = { publishedAt: day, createdAt: day, updatedAt: day };
const news: RelatedItem = {
	id: NEWS,
	collection: 'categories',
	slug: 'news',
	url: '/categories/news',
	...dates,
	data: { name: 'News', size: 'small', topic: TOPIC }
};
const topic: RelatedItem = {
	id: TOPIC,
	collection: 'topics',
	slug: 'web',
	url: undefined,
	...dates,
	data: { name: 'Web' }
};
const related = new Map([news, topic].map((item) => [item.id, item]));
const hello: LiveItem = {
	id: 'a',
	slug: 'hello',
	url: '/posts/hello',
	...dates,
	data: { title: 'Hello', category: NEWS, tags: [{ tag: TOPIC }] }
};
const page = (type: string, connections = {}): CompletePage => ({
	title: 'Page',
	layout: 'main',
	blocks: [{ id: '1', type, version: 1, data: {}, connections }]
});

describe('relation', () => {
	const field = relation(categories, { required: true });

	it('saves an id', () => {
		expect(field.read(NEWS)).toBe(NEWS);
		// Such as the option that was saved while it was still a `select`.
		for (const value of ['news', undefined, 3, { id: NEWS }]) expect(field.read(value)).toBe('');
		expect(readFields(posts.fields, { category: 'news' }).category).toBe('');
	});

	it('says what is wrong', () => {
		const validate = (category: string) => {
			const collection = defineCollection({
				name: 'posts',
				label: 'Posts',
				fields: { category: field }
			});
			return () =>
				validateItem({ ...config, collections: [collection, categories] }, 'posts', {
					version: 1,
					data: { category }
				});
		};
		expect(validate(NEWS)).not.toThrow();
		expect(validate('')).toThrow('category: Choose a category');
	});

	it('gives components the live item, and its own relations', () => {
		const shown = field.show(NEWS, new Map(), { related });
		expect(shown).toEqual({
			id: NEWS,
			slug: 'news',
			url: '/categories/news',
			...dates,
			name: 'News',
			size: 'small',
			topic: { id: TOPIC, slug: 'web', url: undefined, ...dates, name: 'Web' }
		});
		expect(field.show(EVENTS, new Map(), { related })).toBeUndefined();
		expect(field.show(NEWS, new Map())).toBeUndefined();
		// An item of another collection has other fields.
		expect(field.show(TOPIC, new Map(), { related })).toBeUndefined();
	});

	it('is typed', () => {
		type Post = CollectionItem<typeof posts>;
		expectTypeOf<Post['category']>().toEqualTypeOf<CollectionItem<typeof categories> | undefined>();
		expectTypeOf<NonNullable<Post['category']>['size']>().toEqualTypeOf<'big' | 'small'>();
		expect(posts.fields.category.kind).toBe('relation');
	});
});

describe('relation to many', () => {
	const field = relation(topics, { many: true, required: true });

	it('saves ids in their order, each once', () => {
		expect(field.read([TOPIC, 'news', NEWS, TOPIC])).toEqual([TOPIC, NEWS]);
		// Such as the id that was saved while it could only point to one.
		expect(field.read(TOPIC)).toEqual([]);
		expect(v.is(field.schema, [TOPIC])).toBe(true);
		expect(v.is(field.schema, [])).toBe(false);
		expect(v.is(relation(topics, { many: true }).schema, undefined)).toBe(true);
	});

	it('gives components the live items', () => {
		expect(field.show([EVENTS, TOPIC, NEWS], new Map(), { related })).toMatchObject([
			{ id: TOPIC, name: 'Web' }
		]);
		expect(field.show(undefined, new Map())).toEqual([]);
		expectTypeOf(field.show).returns.toEqualTypeOf<CollectionItem<typeof topics>[]>();
	});

	it('is shown as a list in a text field', () => {
		const talks = defineCollection({
			name: 'talks',
			label: 'Talks',
			fields: { title: text(), topics: relation(categories, { many: true }) }
		});
		const sources = findSources(config, card.fields.title, talks);
		expect(sources).toEqual(['title', 'topics.name', 'topics.size', 'createdAt', 'updatedAt']);
		expect(findSources(config, card.fields.href, talks)).toEqual(['url']);

		const events = { ...news, id: EVENTS, data: { name: 'Events', size: 'big' } };
		const item = { ...hello, collection: talks, data: { topics: [EVENTS, TOPIC, NEWS] } };
		const { blocks } = readPage(
			{ ...config, collections: [talks, categories, topics] },
			page('card', {
				category: 'topics.name',
				size: { from: 'topics.size', format: 'option' }
			}),
			undefined,
			undefined,
			{ item, related: new Map([...related, [EVENTS, events]]) }
		);
		expect(blocks[0]?.data).toMatchObject({ category: 'Events, News', size: 'Big, Small' });
	});

	it('can be filtered by', () => {
		const talks = defineCollection({ name: 'talks', label: 'Talks', fields: { topics: field } });
		expect(findConditions(talks, 'topics', topics)).toEqual(['current', 'is', 'not']);
		const is = { field: 'topics', is: 'is' as const, value: TOPIC };
		expect(readFilters(talks, undefined, [is])).toEqual([is]);
		expect(readFilters(talks, undefined, [{ ...is, value: [TOPIC] }])[0]?.value).toBe('');

		const resolve = (data: object) =>
			resolveFilters(config, talks, [{ field: 'topics', is: 'same' }], {
				id: 'a',
				data: { ...data }
			});
		expect(resolve({ topics: [TOPIC, NEWS] })).toMatchObject([{ is: 'is', value: [TOPIC, NEWS] }]);
		expect(resolve({ topics: [] })).toMatchObject([{ is: 'never' }]);
	});
});

describe('relation to the same collection', () => {
	const pages = defineCollection({
		name: 'guides',
		label: 'Guides',
		itemLabel: 'Guide',
		fields: {
			title: text(),
			topic: relation(topics),
			parent: relation('self'),
			next: relation('self', { many: true, required: true })
		}
	});
	const guide = (id: string, data: object): RelatedItem => ({
		...topic,
		id,
		collection: 'guides',
		data: { ...data }
	});
	const { fields } = pages;

	it('points to the collection that has it', () => {
		expect(fields.parent.collection).toBe(pages);
		expect(() => v.parse(fields.next.schema, [])).toThrow('Choose at least one guide');
		expect(findRelationSources({ collections: [pages] }, 'guides')).toMatchObject([
			{ path: 'parent', label: 'Guides: Parent' },
			{ path: 'next', label: 'Guides: Next' }
		]);
		expect(findSources(config, card.fields.title, pages)).toContain('parent.title');
		expect(findConditions(pages, 'parent', pages)).toContain('current');
	});

	it('stops after one step, as items can point to each other', () => {
		const loop = new Map([
			[TOPIC, topic],
			[NEWS, guide(NEWS, { title: 'News', topic: TOPIC, parent: EVENTS, next: [EVENTS] })],
			[EVENTS, guide(EVENTS, { title: 'Events', parent: NEWS, next: [NEWS, EVENTS] })]
		]);
		const shown = fields.next.show([NEWS, EVENTS], new Map(), { related: loop });
		expect(shown).toMatchObject([{ title: 'News', topic: { name: 'Web' } }, { title: 'Events' }]);
		for (const item of shown) {
			expect(item).not.toHaveProperty('next');
			expect(item).not.toHaveProperty('parent');
		}
	});

	it('is typed', () => {
		type Guide = CollectionItem<typeof pages>;
		expectTypeOf<Guide['next'][number]['title']>().toEqualTypeOf<string>();
		expectTypeOf<NonNullable<Guide['parent']>['topic']>().toEqualTypeOf<
			CollectionItem<typeof topics> | undefined
		>();
		expectTypeOf<keyof Guide['next'][number]>().toEqualTypeOf<
			'title' | 'topic' | 'id' | 'slug' | 'url' | 'publishedAt' | 'createdAt' | 'updatedAt'
		>();
		expect(fields.next.kind).toBe('relations');
	});

	it('can use the same fields in several collections', () => {
		const shared = { name: text(), parent: relation('self') };
		const one = defineCollection({ name: 'one', label: 'One', fields: shared });
		const two = defineCollection({ name: 'two', label: 'Two', fields: shared });
		expect(one.fields.parent.collection).toBe(one);
		expect(two.fields.parent.collection).toBe(two);
	});

	it('refuses what it cannot do', () => {
		const list = { links: array({ to: relation('self') }) };
		expect(() => defineCollection({ name: 'x', label: 'X', fields: list })).toThrow('many: true');
		const wrong = defineBlock({ name: 'wrong', label: 'Wrong', fields: { a: relation('self') } });
		expect(() =>
			defineConfig({
				blocks: [block(wrong, component as unknown as Component<BlockProps<typeof wrong>>)],
				layouts: [main]
			})
		).toThrow('only collections can');
	});
});

it('changes what a relation points to', () => {
	const one = relation(topics);
	expect(changeRelation(one, NEWS, TOPIC, true)).toBe(TOPIC);
	expect(changeRelation(one, TOPIC, TOPIC, false)).toBe('');
	// It was changed in the meantime.
	expect(changeRelation(one, NEWS, TOPIC, false)).toBe(NEWS);

	const several = relation(topics, { many: true });
	expect(changeRelation(several, [TOPIC, NEWS], TOPIC, true)).toEqual([TOPIC, NEWS]);
	expect(changeRelation(several, undefined, TOPIC, true)).toEqual([TOPIC]);
	expect(changeRelation(several, [TOPIC, NEWS], TOPIC, false)).toEqual([NEWS]);
});

describe('definitions', () => {
	it('need the collection in the config', () => {
		expect(() => defineConfig({ blocks: [], layouts: [], collections: [posts, topics] })).toThrow(
			'"posts" uses the collection "categories"'
		);
	});

	it('only allow relations in collections', () => {
		const fields = { category: relation(categories) };
		const settings = { list: array(fields) };
		const define = (definition: Parameters<typeof block>[0]) => () =>
			defineConfig({
				blocks: [block(definition, component as never)],
				layouts: [],
				collections: [categories, topics]
			});
		expect(define(defineBlock({ name: 'x', label: 'X', fields }))).toThrow('only collections can');
		expect(define(defineBlock({ name: 'x', label: 'X', fields: {}, settings }))).toThrow('"x"');
	});
});

it('finds relations from both sides', () => {
	expect(findReferences(posts.fields, hello.data).map(({ id }) => id)).toEqual([NEWS, TOPIC]);
	expect(findReferences(posts.fields, { category: 'news', tags: 'broken' })).toEqual([]);
	expect(findRelations(posts.fields).map(({ path }) => path)).toEqual(['category', 'tags.tag']);

	const find = (name: string) =>
		findRelationSources(config, name).map(({ path, label }) => [path, label]);
	expect(find('categories')).toEqual([['category', 'Posts']]);
	expect(find('topics')).toEqual([
		['tags.tag', 'Posts'],
		['topic', 'Categories']
	]);
	expect(find('posts')).toEqual([]);

	const twice = defineCollection({
		name: 'books',
		label: 'Books',
		fields: { author: relation(topics), editor: relation(topics, { label: 'Edited by' }) }
	});
	expect(findRelationSources({ collections: [twice] }, 'topics').map(({ label }) => label)).toEqual(
		['Books: Author', 'Books: Edited by']
	);

	const one = posts.fields.category;
	const several = relation(topics, { many: true });
	expect(toRelationPattern('category', one, NEWS)).toEqual({ category: NEWS });
	expect(toRelationPattern('tags.tag', one, TOPIC)).toEqual({ tags: [{ tag: TOPIC }] });
	expect(toRelationPattern('topics', several, TOPIC)).toEqual({ topics: [TOPIC] });
});

describe('connections', () => {
	it('can show the fields of the related item', () => {
		expect(findSources(config, card.fields.title, posts)).toEqual([
			'title',
			'category.name',
			'category.size',
			'category.createdAt',
			'category.updatedAt',
			'createdAt',
			'updatedAt'
		]);
		expect(findSources(config, card.fields.href, posts)).toEqual(['category.url', 'url']);
		expect(getSourceLabel(posts, 'category.name')).toBe('Category: Name');
	});

	it('start with its title', () => {
		const category = { from: 'category.name' };
		expect(matchConnections(config, card.fields, posts)).toMatchObject({ category });
		expect(connectList(config, cards.fields.cards, posts).fields).toMatchObject({ category });
	});

	const connections = {
		title: 'title',
		category: 'category.name',
		size: { from: 'category.size', format: 'option' },
		href: 'category.url'
	};
	const show = (item: LiveItem, loaded = related) =>
		readPage(config, page('card', connections), undefined, undefined, {
			item: { ...item, collection: posts },
			related: loaded
		});

	it('fill a block', () => {
		const shown = show(hello);
		expect(shown.title).toBe('Hello in News');
		expect(shown.blocks[0]?.data).toEqual({
			title: 'Hello',
			category: 'News',
			size: 'Small',
			href: '/categories/news'
		});
	});

	it('show nothing without a live item', () => {
		const empty = { title: 'Hello', category: '', size: '', href: '' };
		expect(show(hello, new Map()).blocks[0]?.data).toEqual(empty);
		expect(show({ ...hello, data: { title: 'Hello' } }).blocks[0]?.data).toEqual(empty);
	});

	it('fill a list, and only load what it needs', () => {
		const list = {
			collection: 'posts',
			fields: { title: { from: 'title' }, category: { from: 'category.name' } }
		};
		const [query] = findConnectedLists(config, cards.fields, { cards: list }).values();
		expect(Object.keys(query?.fields ?? {})).toEqual(['title', 'category']);

		const loaded: ItemList<LiveItem> = {
			items: [hello],
			total: 1,
			perPage: 6,
			page: 1,
			pageCount: 1
		};
		const { blocks } = readPage(config, page('cards', { cards: list }), undefined, undefined, {
			lists: new Map([['1.cards', loaded]]),
			related
		});
		expect(blocks[0]?.data.cards).toMatchObject({
			items: [{ title: 'Hello', category: 'News', href: '' }]
		});
	});
});

it('gives the related items to lists that are set in code, and to blocks with an item', () => {
	const loaded = { items: [hello], total: 1, perPage: 3, page: 1, pageCount: 1 };
	const lists = new Map([[latest.fields.posts, loaded]]);
	const options = { lists, related, item: { ...hello, collection: posts } };
	const read = (type: string) =>
		readPage(config, page(type), undefined, undefined, options).blocks[0]?.data;

	expect(read('latest')).toMatchObject({ posts: { items: [{ category: { name: 'News' } }] } });
	expect(read('post')).toMatchObject({
		item: { category: { name: 'News' }, tags: [{ tag: { name: 'Web' } }] }
	});
});

describe('filters', () => {
	it('can compare with the item that the page shows', () => {
		expect(findConditions(posts, 'category')).toEqual(['is', 'not']);
		expect(findConditions(posts, 'category', posts)).toEqual(['is', 'not', 'same']);
		expect(findConditions(posts, 'category', categories)).toEqual(['current', 'is', 'not']);
		expect(findConditions(posts, 'tags', topics)).toEqual([]);

		const current = { field: 'category', is: 'current' } as const;
		expect(readFilters(posts, categories, [current])).toEqual([current]);
		expect(readFilters(posts, posts, [current])).toEqual([]);

		const resolve = (is: 'current' | 'same', item?: { id: string; data: object }) =>
			resolveFilters(
				config,
				posts,
				[{ field: 'category', is }],
				item && { ...item, data: { ...item.data } }
			);
		expect(resolve('current', news)).toMatchObject([{ is: 'is', value: NEWS }]);
		expect(resolve('current')).toMatchObject([{ is: 'never' }]);
		expect(resolve('same', hello)).toMatchObject([{ is: 'is', value: NEWS }]);
		expect(resolve('same', { id: 'b', data: {} })).toMatchObject([{ is: 'never' }]);
	});

	it('of visitors use the slugs of live items', () => {
		const visitors = { filters: ['category'], sort: [], search: [] };
		const options = new Map([
			[
				'categories',
				[
					{ id: EVENTS, slug: 'events', title: 'Events' },
					{ id: NEWS, slug: 'news', title: 'News' }
				]
			]
		]);
		const query = {
			collection: posts,
			fields: {},
			perPage: 6,
			paginated: true,
			order: 'desc' as const
		};
		const filter = (category: string) =>
			applyListParams(query, visitors, { category }, options).filters;

		expect(filter('news')).toMatchObject([{ key: 'category', is: 'is', value: NEWS }]);
		expect(filter('gone')).toEqual([]);
		expect(filter(NEWS)).toEqual([]);
		expect(
			getVisitorControls(posts, visitors, query, { category: 'news' }, options).filters
		).toEqual([
			{
				name: 'category',
				label: 'Category',
				kind: 'choice',
				value: 'news',
				options: [
					{ value: 'events', label: 'Events', active: false },
					{ value: 'news', label: 'News', active: true }
				]
			}
		]);
		// Nothing to choose from yet.
		expect(getVisitorControls(posts, visitors, query, {}).filters).toEqual([]);

		const list = { collection: 'posts', fields: {}, visitors };
		expect(findOptionCollections(config, cards.fields, { cards: list })).toEqual([categories]);
	});
});

it('names the places where something is used', () => {
	const usage = {
		pages: ['/a', '/b', '/c'],
		layouts: ['Main'],
		sharedBlocks: ['Offer'],
		items: [],
		siteSettings: false,
		seoSettings: false
	};
	expect(describeUsage(usage)).toBe('the Main layout, the shared block “Offer”, /a, /b, /c');
	expect(describeUsage({ ...usage, pages: [], siteSettings: true, seoSettings: true })).toBe(
		'the site settings, the SEO settings, the Main layout, the shared block “Offer”'
	);
	expect(describeUsage({ ...usage, items: ['Post “A”', 'Post “B”'] })).toBe(
		'the Main layout, the shared block “Offer”, the Post “A”, the Post “B”, /a, and 2 more'
	);
	expect(
		describeUsage({
			pages: [],
			layouts: [],
			sharedBlocks: [],
			items: [],
			siteSettings: false,
			seoSettings: false
		})
	).toBe('');
});
