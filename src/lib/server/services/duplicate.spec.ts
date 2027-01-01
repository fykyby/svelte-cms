import type { Component } from 'svelte';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import { block, defineConfig, layout } from '../../core/config.js';
import { defineBlock, defineCollection, defineLayout } from '../../core/definitions.js';
import { text } from '../../core/fields.js';
import { relation } from '../../core/relations.js';
import { createItemService } from './items.js';
import { createPageService } from './pages.js';
import { createSharedBlockService } from './shared-blocks.js';

const profiles = defineCollection({
	name: 'profiles',
	label: 'Profiles',
	fields: { name: text() }
});
const authors = defineCollection({
	name: 'authors',
	label: 'Authors',
	fields: {
		name: text({ required: true }),
		job: text(),
		profile: relation(profiles, { unique: true }),
		friend: relation(profiles)
	}
});
const cta = defineBlock({
	name: 'cta',
	label: 'CTA',
	fields: { title: text({ required: true }) }
});
const main = defineLayout({ name: 'main', label: 'Main', fields: {} });

/** Nothing is rendered here. */
const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
const config = defineConfig({
	blocks: [block(cta, component)],
	layouts: [layout(main, component)],
	collections: [profiles, authors]
});

const createServices = (db: Awaited<ReturnType<typeof connectUnitDatabase>>['db']) => ({
	pages: createPageService(db, config, { getFiles: () => Promise.resolve(new Map()) }),
	items: createItemService(db, config),
	shared: createSharedBlockService(db, config)
});

const MISSING = '7b7bd4b4-7dd0-4c5e-9d5e-0a8d7f3b1c11';
let services: ReturnType<typeof createServices>;
let close: () => Promise<void>;

beforeAll(async () => {
	const connection = await connectUnitDatabase('duplicate');
	close = connection.close;
	services = createServices(connection.db);
}, 30_000);

afterAll(() => close?.());

describe('duplicating a page', () => {
	const settings = {
		title: 'Copy',
		description: 'About it',
		layout: 'main',
		index: false,
		loginRequired: true,
		skipCache: false,
		image: ''
	};

	it('copies the draft, and leaves the live page alone', async () => {
		const { pages, shared } = services;
		const { id: join } = await shared.create({ name: 'Join', type: 'cta', data: { title: 'J' } });
		const id = await pages.saveDraft('/about', {
			title: 'About',
			layout: 'main',
			blocks: [{ type: 'cta', data: { title: 'Live' } }]
		});
		await pages.publish(id);
		// The second block has a mistake.
		await pages.saveBlocks(id, [{ shared: join }, { type: 'cta', data: {} }]);

		const copy = await pages.getDraft(await pages.duplicate(id, { path: '/copy', ...settings }));
		expect(copy).toMatchObject({ path: '/copy', ...settings, status: 'draft' });
		expect(copy?.blocks).toEqual((await pages.getDraft(id))?.blocks);
		expect(await pages.getPublished('/copy')).toBeUndefined();
		expect((await pages.getPublished('/about'))?.blocks[0]?.data).toEqual({ title: 'Live' });

		await expect(pages.duplicate(id, { path: '/about', ...settings })).rejects.toThrow(
			'There is already a page at "/about"'
		);
	});

	it('refuses the page of a collection, and one that is gone', async () => {
		const { pages } = services;
		const id = await pages.create({ path: '/a/[slug]', collection: 'authors', ...settings });

		await expect(pages.duplicate(id, { path: '/b/[slug]', ...settings })).rejects.toThrow(
			'already has a page'
		);
		await expect(pages.duplicate(MISSING, { path: '/b', ...settings })).rejects.toThrow(
			'no longer exists'
		);
	});
});

describe('duplicating an item', () => {
	it('copies the draft without what only one item can have, so that both can go live', async () => {
		const { items } = services;
		const profile = await items.putDraft('profiles', 'ada', { name: 'Ada' });
		const id = await items.putDraft('authors', 'ada', {
			name: 'Ada',
			job: 'Writer',
			profile,
			friend: profile
		});
		await items.publish(id);

		const copyId = await items.duplicate(id, { slug: 'eve', title: 'Eve' });
		expect(await items.getDraft(copyId)).toMatchObject({
			slug: 'eve',
			status: 'draft',
			data: { name: 'Eve', job: 'Writer', profile: '', friend: profile }
		});
		await items.publish(copyId);

		await expect(items.duplicate(id, { slug: 'eve', title: '' })).rejects.toThrow(
			'There is already an item at "eve"'
		);
	});
});

describe('duplicating a shared block', () => {
	it('copies the draft under another name', async () => {
		const { shared } = services;
		const { id } = await shared.create({ name: 'Note', type: 'cta', data: { title: 'Live' } });
		await shared.publish(id);
		await shared.saveDraft(id, { title: 'Draft' });

		const copy = await shared.getDraft(await shared.duplicate(id, 'Second note'));
		expect(copy).toMatchObject({
			name: 'Second note',
			type: 'cta',
			status: 'draft',
			pages: 0,
			data: { title: 'Draft' }
		});
		await expect(shared.duplicate(id, 'Note')).rejects.toThrow('already a shared block named');
	});
});
