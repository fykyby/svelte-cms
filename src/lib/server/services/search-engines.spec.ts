import { eq } from 'drizzle-orm';
import type { Component } from 'svelte';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import { block, defineConfig, layout } from '../../core/config.js';
import { defineBlock, defineCollection, defineLayout } from '../../core/definitions.js';
import { array, bool, text } from '../../core/fields.js';
import { relation } from '../../core/relations.js';
import type { Database } from '../db/index.js';
import { items as itemsTable } from '../db/schema.js';
import { createItemService } from './items.js';
import { createPageService } from './pages.js';
import { createSearchEngineService } from './search-engines.js';
import { createSiteSettingsService } from './site-settings.js';

const categories = defineCollection({
	name: 'categories',
	label: 'Categories',
	fields: { name: text({ required: true }), secret: bool() }
});
const posts = defineCollection({
	name: 'posts',
	label: 'Posts',
	fields: { title: text({ required: true }), category: relation(categories, { required: true }) },
	page: ({ title, category }) => {
		if (title === 'Broken') throw new Error('Broken');
		return { title, index: !category?.secret };
	}
});
const jobs = defineCollection({
	name: 'jobs',
	label: 'Jobs',
	fields: { title: text({ required: true }) }
});
const cards = defineBlock({
	name: 'cards',
	label: 'Cards',
	fields: { cards: array({ title: text() }, { paginate: true }) }
});

/** Nothing is rendered here. */
const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
const config = defineConfig({
	blocks: [block(cards, component)],
	layouts: [layout(defineLayout({ name: 'main', label: 'Main', fields: {} }), component)],
	collections: [categories, posts, jobs]
});

const media = { getFiles: () => Promise.resolve(new Map()) };
const createServices = (db: Database) => ({
	pages: createPageService(db, config, media),
	items: createItemService(db, config),
	settings: createSiteSettingsService(db),
	searchEngines: createSearchEngineService(db, config, media, 'https://site.test')
});

let db: Database;
let close: () => Promise<void>;
let services: ReturnType<typeof createServices>;

const publishPage = async (path: string, input: { index?: boolean; collection?: string } = {}) => {
	const { pages } = services;
	const id = await pages.saveDraft(path, { title: path, layout: 'main', blocks: [], ...input });
	await pages.publish(id);
	return id;
};
const publishItem = async (collection: string, slug: string, data: Record<string, unknown>) => {
	const id = await services.items.putDraft(collection, slug, data);
	await services.items.publish(id);
	return id;
};
const listPaths = async () =>
	(await services.searchEngines.getSitemap()).map(({ url }) =>
		url.replace('https://site.test', '')
	);

beforeAll(async () => {
	({ db, close } = await connectUnitDatabase('search_engines'));
	services = createServices(db);

	await publishPage('/');
	await publishPage('/über-uns');
	await publishPage('/hidden', { index: false });
	await publishPage('/news/own', { index: false });
	await publishPage('/[category]/[slug]', { collection: 'posts' });
	await publishPage('/jobs/[slug]', { collection: 'jobs', index: false });
	await services.pages.saveDraft('/draft', { title: 'Draft', layout: 'main', blocks: [] });
	await services.settings.setNotFoundPage(await publishPage('/404'));

	const news = await publishItem('categories', 'news', { name: 'News' });
	const secret = await publishItem('categories', 'secret', { name: 'Secret', secret: true });
	await publishItem('posts', 'first', { title: 'First', category: news });
	await publishItem('posts', 'own', { title: 'Behind a page', category: news });
	await publishItem('posts', 'classified', { title: 'Classified', category: secret });
	await publishItem('posts', 'broken', { title: 'Broken', category: news });
	await services.items.putDraft('posts', 'unfinished', { title: 'Unfinished', category: news });
	await publishItem('jobs', 'baker', { title: 'Baker' });
}, 30_000);

afterAll(() => close?.());

describe('getSitemap', () => {
	it('lists only live pages and items that are not hidden', async () => {
		expect(await listPaths()).toEqual(['/', '/%C3%BCber-uns', '/news/first']);
	});

	it('follows the draft of a page only once it is published', async () => {
		const id = await publishPage('/toggled');
		await services.pages.setIndex(id, false);
		expect(await listPaths()).toContain('/toggled');
		expect((await services.pages.getDraft(id))?.status).toBe('changed');

		await services.pages.publish(id);
		expect(await listPaths()).not.toContain('/toggled');
		expect((await services.pages.getPublished('/toggled'))?.index).toBe(false);
		await services.pages.delete(id);
	});

	it('says when what visitors see last changed, not when a draft was saved', async () => {
		const find = async () =>
			(await services.searchEngines.getSitemap()).find(({ url }) => url.endsWith('/news/first'))
				?.changedAt;
		const old = new Date('2026-01-01T00:00:00Z');
		await db
			.update(itemsTable)
			.set({ publishedAt: old, publishedChangedAt: old })
			.where(eq(itemsTable.slug, 'first'));
		const [row] = await db.select().from(itemsTable).where(eq(itemsTable.slug, 'first'));
		if (!row) throw new Error('There is no such item');

		await services.items.saveDraft(row.id, { ...row.draft.data, title: 'Again' });
		expect(await find()).toEqual(old);
		await services.items.publish(row.id);
		expect((await find())?.getTime()).toBeGreaterThan(old.getTime());
		const [published] = await db.select().from(itemsTable).where(eq(itemsTable.id, row.id));
		expect(published?.publishedAt).toEqual(old);
	});
});

describe('getPublished', () => {
	it('hides an item because of its page or what the code says', async () => {
		const isListed = async (path: string) => (await services.pages.getPublished(path))?.index;

		expect(await isListed('/news/first')).toBe(true);
		expect(await isListed('/secret/classified')).toBe(false);
		expect(await isListed('/jobs/baker')).toBe(false);
	});

	it('has the page of a list in its address, but not what visitors chose', async () => {
		for (let index = 0; index < 3; index++) {
			await publishItem('jobs', `job-${index}`, { title: `Job ${index}` });
		}
		const { pages } = services;
		await pages.publish(
			await pages.saveDraft('/all-jobs', {
				title: 'Jobs',
				layout: 'main',
				blocks: [
					{
						type: 'cards',
						data: {},
						connections: {
							cards: {
								collection: 'jobs',
								fields: { title: { from: 'title' } },
								order: 'desc',
								limit: 1,
								visitors: { filters: [], sort: ['title'], search: ['title'] }
							}
						}
					}
				]
			})
		);
		const addressOf = async (...args: Parameters<typeof pages.getPublished>) =>
			(await pages.getPublished(...args))?.address;

		expect(await addressOf('/all-jobs')).toBe('/all-jobs');
		expect(await addressOf('/all-jobs/', 2)).toBe('/all-jobs?page=2');
		expect(await addressOf('/all-jobs', 2, { sort: 'title' })).toBe('/all-jobs');
		// Without a list, the number has no effect.
		expect(await addressOf('/news/first', 2)).toBe('/news/first');
	});
});

describe('the setting for the whole site', () => {
	it('is on until it is turned off', async () => {
		const { settings } = services;
		expect(await settings.isIndexed()).toBe(true);
		await settings.setIndexed(false);
		expect(await settings.isIndexed()).toBe(false);
		expect((await settings.get()).indexed).toBe(false);
		await settings.setIndexed(true);
	});
});
