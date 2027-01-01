import type { Component } from 'svelte';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import { block, defineConfig, layout } from '../../core/config.js';
import { defineBlock, defineCollection, defineLayout } from '../../core/definitions.js';
import { text } from '../../core/fields.js';
import { relation } from '../../core/relations.js';
import { createItemService } from './items.js';
import { createLayoutService } from './layouts.js';
import { createPageService } from './pages.js';
import { createSharedBlockService } from './shared-blocks.js';

const topics = defineCollection({ name: 'topics', label: 'Topics', fields: { name: text() } });
const posts = defineCollection({
	name: 'posts',
	label: 'Posts',
	fields: { title: text(), topic: relation(topics) }
});
const cta = defineBlock({ name: 'cta', label: 'CTA', fields: { title: text() } });
const main = defineLayout({ name: 'main', label: 'Main', fields: { footer: text() } });

/** Nothing is rendered here. */
const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
const config = defineConfig({
	blocks: [block(cta, component)],
	layouts: [layout(main, component)],
	collections: [topics, posts]
});

const createServices = (db: Awaited<ReturnType<typeof connectUnitDatabase>>['db']) => ({
	pages: createPageService(db, config, { getFiles: () => Promise.resolve(new Map()) }),
	items: createItemService(db, config),
	layouts: createLayoutService(db, config),
	shared: createSharedBlockService(db, config)
});

let services: ReturnType<typeof createServices>;
let close: () => Promise<void>;

beforeAll(async () => {
	const connection = await connectUnitDatabase('revisions');
	close = connection.close;
	services = createServices(connection.db);
}, 30_000);

afterAll(() => close?.());

const settings = {
	title: 'Page',
	description: '',
	layout: 'main',
	index: true,
	loginRequired: false,
	skipCache: false,
	image: ''
};
const blocks = (title: string) => [{ id: 'a', type: 'cta', data: { title } }];

it('neither saves nor publishes a page over blocks that are newer', async () => {
	const { pages } = services;
	const id = await pages.create({ path: '/page', ...settings });
	const start = (await pages.getDraft(id))?.revision ?? 0;

	expect(await pages.saveBlocks(id, blocks('First'), start)).toEqual({ revision: start + 1 });
	const newer = {
		revision: start + 1,
		content: [expect.objectContaining({ id: 'a', data: { title: 'First' } })]
	};
	expect(await pages.saveBlocks(id, blocks('Second'), start)).toEqual({ newer });
	expect(await pages.publish(id, start)).toEqual({ newer });
	expect(await pages.getDraft(id)).toMatchObject({
		blocks: newer.content,
		revision: start + 1,
		status: 'draft'
	});
	expect(await pages.getPublished('/page')).toBeUndefined();

	// Neither these settings nor publishing change the blocks.
	await pages.updateSettings(id, { path: '/page', ...settings, title: 'Renamed' });
	expect(await pages.publish(id, start + 1)).toEqual({ revision: start + 1 });
	expect(await pages.saveBlocks(id, blocks('Second'), start + 1)).toEqual({ revision: start + 2 });
});

it('lets only one of two saves at the same time through', async () => {
	const { pages } = services;
	const id = await pages.create({ path: '/race', ...settings });
	const start = (await pages.getDraft(id))?.revision ?? 0;

	const results = await Promise.all(
		['One', 'Two', 'Three'].map((title) => pages.saveBlocks(id, blocks(title), start))
	);
	expect(results.filter(({ newer }) => !newer)).toHaveLength(1);
});

it('does the same for shared blocks', async () => {
	const { shared } = services;
	const { id } = await shared.create({ name: 'Join', type: 'cta', data: { title: 'Old' } });
	const start = (await shared.getDraft(id))?.revision ?? 0;

	await shared.saveDraft(id, { title: 'First' }, start);
	const newer = { revision: start + 1, content: { title: 'First' } };
	expect(await shared.saveDraft(id, { title: 'Second' }, start)).toEqual({ newer });
	expect(await shared.publish(id, start)).toEqual({ newer });
	expect(await shared.getDraft(id)).toMatchObject({ data: { title: 'First' }, status: 'draft' });
});

it('does the same for layouts, also when both save the first content', async () => {
	const { layouts } = services;
	expect((await layouts.getDraft('main'))?.revision).toBe(0);

	const results = await Promise.all([
		layouts.saveDraft('main', { footer: 'One' }, 0),
		layouts.saveDraft('main', { footer: 'Two' }, 0)
	]);
	expect(results.filter(({ newer }) => !newer)).toEqual([{ revision: 1 }]);

	expect(await layouts.saveDraft('main', { footer: 'Three' }, 1)).toEqual({ revision: 2 });
	expect(await layouts.publish('main', 1)).toEqual({
		newer: { revision: 2, content: { footer: 'Three' } }
	});
	expect(await layouts.getDraft('main')).toMatchObject({ revision: 2, status: 'draft' });
});

it('counts a relation that was changed from the other side', async () => {
	const { items } = services;
	const topic = await items.putDraft('topics', 'news', { name: 'News' });
	const post = await items.putDraft('posts', 'post', { title: 'Post' });
	const start = (await items.getDraft(post))?.revision ?? 0;

	await items.relate({
		id: topic,
		collection: 'posts',
		path: 'topic',
		changes: { add: [post], remove: [], live: false }
	});
	const newer = { revision: start + 1, content: { title: 'Post', topic } };
	expect(await items.saveDraft(post, { title: 'Changed' }, start)).toEqual({ newer });
	expect(await items.publish(post, start)).toEqual({ newer });
	expect(await items.getDraft(post)).toMatchObject({ data: { title: 'Post', topic } });
});

it('goes back to the live page, settings included', async () => {
	const { pages } = services;
	const id = await pages.create({ path: '/discard', ...settings });
	await expect(pages.discardDraft(id)).rejects.toThrow('no live version');

	const first = await pages.saveBlocks(id, blocks('Live'));
	await pages.publish(id);
	await pages.updateSettings(id, { path: '/moved', ...settings, title: 'Renamed' });
	await pages.saveBlocks(id, blocks('Draft'));
	const draft = await pages.getDraft(id);
	expect(draft).toMatchObject({ status: 'changed', title: 'Renamed' });

	expect(await pages.discardDraft(id, first.newer ? 0 : first.revision)).toMatchObject({
		newer: { revision: draft?.revision }
	});
	const revision = (draft?.revision ?? 0) + 1;
	expect(await pages.discardDraft(id, draft?.revision)).toEqual({ revision });
	expect(await pages.getDraft(id)).toMatchObject({
		path: '/moved',
		title: 'Page',
		status: 'published',
		blocks: [{ id: 'a', data: { title: 'Live' } }]
	});

	// Nothing changes the second time, so other editors aren't told that something did.
	expect(await pages.discardDraft(id, revision)).toEqual({ revision });
});

it('goes back to what is live for items, shared blocks and layouts', async () => {
	const { items, shared, layouts } = services;
	const item = await items.putDraft('topics', 'discard', { name: 'Live' });
	await expect(items.discardDraft(item)).rejects.toThrow('no live version');
	await items.publish(item);
	await items.saveDraft(item, { name: 'Draft' });
	await items.discardDraft(item);
	expect(await items.getDraft(item)).toMatchObject({ data: { name: 'Live' }, status: 'published' });

	const { id } = await shared.create({ name: 'Discard', type: 'cta', data: { title: 'Live' } });
	await expect(shared.discardDraft(id)).rejects.toThrow('no live version');
	await shared.publish(id);
	await shared.saveDraft(id, { title: 'Draft' });
	await shared.discardDraft(id);
	expect(await shared.getDraft(id)).toMatchObject({ data: { title: 'Live' }, status: 'published' });

	await layouts.saveDraft('main', { footer: 'Live' });
	await layouts.publish('main');
	await layouts.saveDraft('main', { footer: 'Draft' });
	await layouts.discardDraft('main');
	expect(await layouts.getDraft('main')).toMatchObject({
		data: { footer: 'Live' },
		status: 'published'
	});
});
