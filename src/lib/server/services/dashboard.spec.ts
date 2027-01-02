import type { Component } from 'svelte';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import { block, defineConfig, layout } from '../../core/config.js';
import { defineBlock, defineCollection, defineLayout } from '../../core/definitions.js';
import { text } from '../../core/fields.js';
import { items, media } from '../db/schema.js';
import { createDashboardService } from './dashboard.js';
import { createItemService } from './items.js';
import { createLayoutService } from './layouts.js';
import { createPageService } from './pages.js';
import { createSharedBlockService } from './shared-blocks.js';

const fields = { title: text() };
/** Nothing is rendered here. */
const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
const config = defineConfig({
	blocks: [block(defineBlock({ name: 'cta', label: 'CTA', fields }), component)],
	layouts: [layout(defineLayout({ name: 'main', label: 'Main', fields }), component)],
	collections: [
		defineCollection({ name: 'posts', label: 'Posts', fields }),
		defineCollection({ name: 'tags', label: 'Tags', fields }),
		defineCollection({ name: 'messages', label: 'Messages', private: true, fields })
	]
});

let db: Awaited<ReturnType<typeof connectUnitDatabase>>['db'];
let close: () => Promise<void>;

beforeAll(async () => {
	({ db, close } = await connectUnitDatabase('dashboard'));
}, 30_000);

afterAll(() => close?.());

it('counts all content, and lists what was last changed', async () => {
	const dashboard = createDashboardService(db, config);
	const empty = { total: 0, draft: 0, changed: 0, isPrivate: false };
	const posts = { ...empty, kind: 'item', collection: 'posts', label: 'Posts' };
	const tags = { ...empty, kind: 'item', collection: 'tags', label: 'Tags' };
	const messages = {
		...empty,
		kind: 'item',
		collection: 'messages',
		label: 'Messages',
		isPrivate: true
	};
	expect(await dashboard.getOverview(() => true, { privateFiles: true })).toEqual({
		counts: [
			{ ...empty, kind: 'page', label: 'Pages' },
			posts,
			tags,
			messages,
			{ ...empty, kind: 'sharedBlock', label: 'Shared Blocks' },
			{ ...empty, kind: 'layout', label: 'Layouts', total: 1 }
		],
		files: 0,
		latest: []
	});

	const pages = createPageService(db, config, { getFiles: () => Promise.resolve(new Map()) });
	const itemService = createItemService(db, config);
	const page = { title: 'Page', layout: 'main', blocks: [] };
	await pages.publish(await pages.saveDraft('/live', page));
	await pages.saveDraft('/draft', page);
	const changed = await pages.saveDraft('/changed', page);
	await pages.publish(changed);
	await pages.saveBlocks(changed, [{ type: 'cta', data: { title: 'New' } }]);
	await itemService.putDraft('posts', 'first', { title: 'First' });
	await itemService.putDraft('posts', 'untitled', {});
	await createSharedBlockService(db, config).create({ name: 'Join', type: 'cta', data: {} });
	await createLayoutService(db, config).saveDraft('main', { title: 'Saved' });
	// The first is private, and the other is no longer in the config.
	const draft = { version: 1, data: {} };
	await db.insert(items).values([
		{ collection: 'messages', slug: 'hello', draft },
		{ collection: 'gone', slug: 'old', draft }
	]);
	const file = { folder: crypto.randomUUID(), name: 'File', size: 1 };
	await db.insert(media).values([file, { ...file, upload: true }]);

	const { counts, files, latest } = await dashboard.getOverview(() => true, { privateFiles: true });
	expect(files).toBe(1);
	expect(counts).toEqual([
		{ ...empty, kind: 'page', label: 'Pages', total: 3, draft: 1, changed: 1 },
		{ ...posts, total: 2, draft: 2 },
		tags,
		{ ...messages, total: 1, draft: 1 },
		{ ...empty, kind: 'sharedBlock', label: 'Shared Blocks', total: 1, draft: 1 },
		{ ...empty, kind: 'layout', label: 'Layouts', total: 1, draft: 1 }
	]);
	const visible = await dashboard.getOverview((collection) => !collection.private, {
		privateFiles: false
	});
	expect(visible.counts.map(({ label }) => label)).not.toContain('Messages');
	expect(visible.counts).toHaveLength(counts.length - 1);
	expect(latest.map(({ label, title, status }) => [label, title, status])).toEqual([
		['Layout', 'Main', 'draft'],
		['Shared block', 'Join', 'draft'],
		['Posts', 'untitled', 'draft'],
		['Posts', 'First', 'draft'],
		['Page', '/changed', 'changed'],
		['Page', '/draft', 'draft']
	]);
});

it('only lists the last changes', async () => {
	const itemService = createItemService(db, config);
	for (let number = 1; number <= 9; number++) {
		await itemService.putDraft('tags', `tag-${number}`, { title: `Tag ${number}` });
	}
	const { latest } = await createDashboardService(db, config).getOverview(() => true, {
		privateFiles: true
	});
	expect(latest).toHaveLength(6);
	expect(latest[0]?.title).toBe('Tag 9');
});
