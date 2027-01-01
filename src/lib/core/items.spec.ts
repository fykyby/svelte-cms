import type { Component } from 'svelte';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { block, defineConfig, layout } from './config.js';
import {
	checkItemBlocks,
	ContentError,
	findPageLists,
	readDraftShared,
	readPage,
	validateItem,
	type CompletePage
} from './content.js';
import {
	defineBlock,
	defineCollection,
	defineLayout,
	type BlockProps,
	type CollectionItem
} from './definitions.js';
import { array, number, text } from './fields.js';
import { items, type ItemList, type LiveItem } from './items.js';

const posts = defineCollection({
	name: 'posts',
	label: 'Posts',
	itemLabel: 'Post',
	fields: { title: text({ required: true }), summary: text(), views: number() },
	page: ({ title, summary }) => ({ title: `${title}!`, description: summary })
});
const post = defineBlock({ name: 'post', label: 'Post', item: posts, fields: { note: text() } });
const list = defineBlock({
	name: 'list',
	label: 'List',
	fields: { posts: items(posts, { pick: ['title'], perPage: 2 }) }
});
const main = defineLayout({ name: 'main', label: 'Main', fields: {} });

const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
const Post = component as unknown as Component<BlockProps<typeof post>>;
const List = component as unknown as Component<BlockProps<typeof list>>;
const config = defineConfig({
	blocks: [block(post, Post), block(list, List)],
	layouts: [layout(main, component as unknown as Component)],
	collections: [posts]
});

const dates = {
	publishedAt: new Date('2026-05-31'),
	createdAt: new Date('2026-05-01'),
	updatedAt: new Date('2026-06-02')
};
const item: LiveItem = {
	id: 'a',
	slug: 'hello',
	url: '/posts/hello',
	...dates,
	data: { title: 'Hello', summary: 'Short', views: 3, removed: true }
};
const page = (type: string): CompletePage => ({
	title: 'Template',
	description: 'Fallback',
	layout: 'main',
	blocks: [{ id: '1', type, version: 1, data: { note: 'Note' } }]
});

it('gives components typed items', () => {
	expect(post.item).toBe(posts);
	expectTypeOf<BlockProps<typeof post>['item']>().toEqualTypeOf<CollectionItem<typeof posts>>();
	expectTypeOf<CollectionItem<typeof posts>['title']>().toEqualTypeOf<string>();
	expectTypeOf<CollectionItem<typeof posts>['url']>().toEqualTypeOf<string | undefined>();
	type Listed = BlockProps<typeof list>['posts']['items'][number];
	expectTypeOf<Listed['title']>().toEqualTypeOf<string>();
	expectTypeOf<Listed>().not.toHaveProperty('summary');
	expectTypeOf<BlockProps<typeof list>>().not.toHaveProperty('item');
});

describe('readPage', () => {
	it('gives the item to its blocks, and its title to the page', () => {
		const shown = readPage(config, page('post'), undefined, undefined, {
			item: { ...item, collection: posts }
		});

		expect(shown).toMatchObject({ title: 'Hello!', description: 'Short' });
		expect(shown.blocks[0]?.data).toEqual({
			note: 'Note',
			item: {
				id: 'a',
				slug: 'hello',
				url: '/posts/hello',
				...dates,
				title: 'Hello',
				summary: 'Short',
				views: 3
			}
		});
	});

	it('uses what the page says if the item says nothing', () => {
		const empty = {
			...item,
			data: {},
			collection: { ...posts, page: undefined, structuredData: undefined }
		};
		expect(readPage(config, page('post'), undefined, undefined, { item: empty })).toMatchObject({
			title: 'Template',
			description: 'Fallback'
		});
	});

	it('leaves out blocks whose item is missing', () => {
		expect(readPage(config, page('post'), undefined).blocks).toEqual([]);
	});

	it('only gives lists the fields they picked', () => {
		const [field] = findPageLists(config, page('list')).keys();
		if (!field) throw new Error('The list is missing');
		const loaded: ItemList<LiveItem> = {
			items: [item],
			total: 5,
			perPage: 2,
			page: 2,
			pageCount: 3
		};
		const lists = new Map([[field, loaded]]);
		const { blocks } = readPage(config, page('list'), undefined, undefined, { lists });

		expect(blocks[0]?.data.posts).toEqual({
			...loaded,
			items: [{ id: 'a', slug: 'hello', url: '/posts/hello', ...dates, title: 'Hello' }]
		});
	});

	it('shows an empty list if nothing was loaded', () => {
		const { blocks } = readPage(config, page('list'), undefined);
		expect(blocks[0]?.data.posts).toMatchObject({ items: [], total: 0, pageCount: 1 });
	});
});

it('only allows blocks with an item on the page for its collection', () => {
	const { blocks } = page('post');
	expect(() => checkItemBlocks(config, blocks, 'posts')).not.toThrow();
	expect(() => checkItemBlocks(config, blocks, null)).toThrow(ContentError);
	expect(() => readDraftShared(config, 'post', {})).toThrow("“Post” can't be shared");
});

it('says what is wrong with an item', () => {
	expect(() => validateItem(config, 'posts', { version: 1, data: {} })).toThrow(
		'Post is not valid. title: This field is required'
	);
});

describe('definitions', () => {
	const define = (fields: Parameters<typeof defineCollection>[0]['fields']) =>
		defineCollection({ name: 'x', label: 'X', fields });

	it('refuses fields that would clash', () => {
		expect(() => define({ url: text() })).toThrow('rename the field "url"');
		expect(() => define({ related: array({ posts: items(posts, {}) }) })).toThrow('`items` field');
		expect(() =>
			defineBlock({ name: 'x', label: 'X', item: posts, fields: { item: text() } })
		).toThrow('"item"');
	});

	it('refuses collections that are not in the config', () => {
		expect(() => defineConfig({ blocks: [block(list, List)], layouts: [] })).toThrow(
			'"list" uses the collection "posts"'
		);
	});

	it('refuses lists with pages in a layout', () => {
		const withList = (options: { limit?: number }) =>
			defineConfig({
				blocks: [],
				layouts: [
					layout(
						defineLayout({ name: 'x', label: 'X', fields: { posts: items(posts, options) } }),
						component as never
					)
				],
				collections: [posts]
			});
		expect(() => withList({})).toThrow('need a `limit`');
		expect(() => withList({ limit: 3 })).not.toThrow();
	});
});
