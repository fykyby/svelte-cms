import type { Component } from 'svelte';
import { describe, expect, it } from 'vitest';
import { block, defineConfig } from './config.js';
import { readConnections } from './connections.js';
import { migrateBlock, type StoredBlock } from './content.js';
import { defineBlock, defineCollection } from './definitions.js';
import { array, bool, date, link, select, text } from './fields.js';
import { getCurrentKey, migrateContent } from './migrations.js';
import { relation } from './relations.js';

const hero = defineBlock({
	name: 'hero',
	label: 'Hero',
	fields: { heading: text(), buttons: array({ label: text(), href: link() }) },
	settings: { align: select(['left', 'center']) },
	migrations: {
		2: { rename: { title: 'name' } },
		3: {
			rename: { name: 'heading' },
			data: ({ href, ...data }) => ({ ...data, buttons: href ? [{ label: 'More', href }] : [] })
		},
		4: { settings: ({ centered }) => (centered ? { align: 'center' } : {}) }
	}
});

describe('versions', () => {
	const define = (migrations?: Record<number, object>) =>
		defineBlock({ name: 'cta', label: 'CTA', fields: {}, migrations });

	it('are those of the last migration', () => {
		expect(define().version).toBe(1);
		expect(define({ 2: {}, 3: {} }).version).toBe(3);
	});

	it.each([[{ 1: {} }], [{ 3: {} }], [{ 2: {}, 4: {} }]])('have no gaps: %j', (migrations) => {
		expect(() => define(migrations)).toThrow('numbered 2, 3, 4');
	});
});

describe('migrateContent', () => {
	it('runs all migrations since the saved version, in their order', () => {
		expect(migrateContent(hero, { version: 1, data: { title: 'Hi', href: '/a' } })).toEqual({
			version: 4,
			data: { heading: 'Hi', buttons: [{ label: 'More', href: '/a' }] }
		});
		expect(migrateContent(hero, { version: 3, data: { title: 'Kept', href: '/a' } })).toEqual({
			version: 4,
			data: { title: 'Kept', href: '/a' }
		});
	});

	it('leaves content alone that is up to date, or newer', () => {
		const current = { version: 4, data: { title: 'Hi' } };
		const newer = { version: 5, data: { title: 'Hi' } };
		expect(migrateContent(hero, current)).toBe(current);
		expect(migrateContent(hero, newer)).toBe(newer);
	});

	it('can swap names, and changes nothing that it was given', () => {
		const pair = defineCollection({
			name: 'pairs',
			label: 'Pairs',
			fields: { a: text(), b: text(), list: array({ name: text() }) },
			migrations: {
				2: {
					rename: { a: 'b', b: 'a' },
					data: (data) => {
						(data.list as unknown[]).push({ name: 'new' });
						return data;
					}
				}
			}
		});
		const saved = { version: 1, data: { a: 1, b: 2, list: [] } };
		expect(migrateContent(pair, saved).data).toEqual({ a: 2, b: 1, list: [{ name: 'new' }] });
		expect(saved.data).toEqual({ a: 1, b: 2, list: [] });
	});

	it('refuses a migration that returns nothing', () => {
		const broken = defineCollection({
			name: 'broken',
			label: 'Broken',
			fields: {},
			migrations: { 2: { data: (() => undefined) as never } }
		});
		expect(() => migrateContent(broken, { version: 1, data: {} })).toThrow('has to return');
	});
});

const component = (() => ({})) as unknown as Component<Record<string, unknown>>;

describe('migrateBlock', () => {
	const config = defineConfig({ blocks: [block(hero, component)], layouts: [] });
	const types = new Map([['shared-1', 'hero']]);

	it('keeps renamed fields connected, and migrates the settings', () => {
		const saved: StoredBlock = {
			id: 'a',
			type: 'hero',
			version: 1,
			data: { title: '' },
			connections: { title: { from: 'name' } },
			settings: { centered: true }
		};
		expect(migrateBlock(config, saved, types)).toEqual({
			id: 'a',
			type: 'hero',
			version: 4,
			data: { heading: '', buttons: [] },
			connections: { heading: { from: 'name' } },
			settings: { align: 'center' }
		});
	});

	it('migrates the settings of a shared block once', () => {
		const saved = { id: 'a', shared: 'shared-1', settings: { centered: true } };
		const migrated = migrateBlock(config, saved, types);
		expect(migrated).toEqual({
			id: 'a',
			shared: 'shared-1',
			version: 4,
			settings: { align: 'center' }
		});
		expect(migrateBlock(config, migrated, types)).toBe(migrated);
	});

	it('leaves blocks alone that are not in the config', () => {
		const own = { id: 'a', type: 'gone', version: 1, data: {} };
		const shared = { id: 'a', shared: 'shared-2' };
		expect(migrateBlock(config, own, types)).toBe(own);
		expect(migrateBlock(config, shared, types)).toBe(shared);
	});
});

describe('renamed fields of a collection', () => {
	const topics = defineCollection({
		name: 'topics',
		label: 'Topics',
		fields: { label: text() },
		migrations: { 2: { rename: { name: 'label' } } }
	});
	const posts = defineCollection({
		name: 'posts',
		label: 'Posts',
		fields: { heading: text(), day: date(), pinned: bool(), topic: relation(topics) },
		migrations: {
			2: { rename: { title: 'name', date: 'day', featured: 'pinned' } },
			3: { rename: { name: 'heading', category: 'topic' } }
		}
	});
	const list = { cards: array({ title: text(), topic: text() }, { paginate: true }) };
	const config = defineConfig({ blocks: [], layouts: [], collections: [topics, posts] });

	it('have their current name, unless another field has the old one', () => {
		expect(getCurrentKey(posts, 'title')).toBe('heading');
		expect(getCurrentKey(posts, 'name')).toBe('heading');
		expect(getCurrentKey(posts, 'heading')).toBe('heading');
		expect(getCurrentKey(posts, 'other')).toBe('other');
		const reused = { fields: { title: text(), heading: text() }, migrations: posts.migrations };
		expect(getCurrentKey(reused, 'title')).toBe('title');
	});

	it('stay connected to fields, filters and orders', () => {
		const saved = {
			cards: {
				collection: 'posts',
				fields: { title: { from: 'title' }, topic: { from: 'category.name' } },
				filters: [{ field: 'featured', is: 'on' }],
				visitors: { filters: ['category'], sort: ['-date'], search: ['title'] },
				orderBy: 'date',
				order: 'asc',
				limit: 3
			}
		};
		expect(readConnections(config, list, undefined, saved)).toEqual({
			cards: {
				collection: 'posts',
				fields: { title: { from: 'heading' }, topic: { from: 'topic.label' } },
				filters: [{ field: 'pinned', is: 'on' }],
				visitors: { filters: ['topic'], sort: ['-day'], search: ['heading'] },
				orderBy: 'day',
				order: 'asc',
				limit: 3
			}
		});
	});
});
