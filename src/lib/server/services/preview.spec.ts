import postgres from 'postgres';
import type { Component } from 'svelte';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testDatabaseUrl } from '../../../../e2e/database.js';
import { block, defineConfig, layout } from '../../core/config.js';
import { defineBlock, defineCollection, defineLayout } from '../../core/definitions.js';
import { array, link, text } from '../../core/fields.js';
import { relation } from '../../core/relations.js';
import { connect, type Database } from '../db/index.js';
import { items } from '../db/schema.js';
import { createItemService } from './items.js';
import { createLayoutService } from './layouts.js';
import { createPageService } from './pages.js';
import { createSharedBlockService } from './shared-blocks.js';
import { createSiteSettingsService } from './site-settings.js';

const sections = defineCollection({
	name: 'sections',
	label: 'Sections',
	itemLabel: 'Section',
	fields: { name: text({ required: true }) }
});
const categories = defineCollection({
	name: 'categories',
	label: 'Categories',
	itemLabel: 'Category',
	fields: { name: text({ required: true }), section: relation(sections, { required: true }) }
});
const posts = defineCollection({
	name: 'posts',
	label: 'Posts',
	itemLabel: 'Post',
	fields: { title: text({ required: true }), category: relation(categories, { required: true }) },
	page: ({ title }) => ({ title })
});
const cta = defineBlock({
	name: 'cta',
	label: 'CTA',
	fields: { title: text({ required: true }), href: link() }
});
const article = defineBlock({ name: 'article', label: 'Article', item: posts, fields: {} });
const cards = defineBlock({
	name: 'cards',
	label: 'Cards',
	fields: { cards: array({ title: text(), category: text(), href: link() }, { paginate: true }) }
});
const main = defineLayout({ name: 'main', label: 'Main', fields: { siteName: text() } });
const unused = defineLayout({ name: 'unused', label: 'Unused', fields: {} });

/** Nothing is rendered here. */
const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
const config = defineConfig({
	blocks: [block(cta, component), block(article, component), block(cards, component)],
	layouts: [layout(main, component), layout(unused, component)],
	collections: [sections, categories, posts]
});

// Apart from the one of the end-to-end tests, which can run at the same time.
const database = new URL(testDatabaseUrl);
database.pathname = database.pathname.replace(/_test$/, '_unit_test');

async function resetDatabase() {
	const name = decodeURIComponent(database.pathname.slice(1));
	const server = new URL(database);
	server.pathname = '/postgres';
	const sql = postgres(server.href, { max: 1, onnotice: () => {} });
	try {
		await sql`drop database if exists ${sql(name)} with (force)`;
		await sql`create database ${sql(name)}`;
	} finally {
		await sql.end();
	}
}

let db: Database;
let close: () => Promise<void>;
let services: ReturnType<typeof createServices>;

const createServices = (db: Database) => ({
	pages: createPageService(db, config, { getFiles: () => Promise.resolve(new Map()) }),
	items: createItemService(db, config),
	layouts: createLayoutService(db, config),
	shared: createSharedBlockService(db, config),
	settings: createSiteSettingsService(db)
});

const ids = {
	news: '',
	guides: '',
	added: '',
	about: '',
	postPage: '',
	secret: '',
	shared: '',
	liveSection: '',
	changed: '',
	lost: '',
	sharedOnPosts: '',
	sharedNowhere: ''
};

const newestFirst = {
	collection: 'posts',
	fields: { title: { from: 'title' }, category: { from: 'category.name' }, href: { from: 'url' } },
	order: 'desc',
	limit: 10
};

const postsPage = (cards: object) => ({
	title: 'Posts',
	layout: 'main',
	blocks: [{ type: 'cards', data: {}, connections: { cards } }]
});

/** Each test only reads. Live content comes first, then drafts that change all of it. */
beforeAll(async () => {
	await resetDatabase();
	({ db, close } = await connect(database.href));
	services = createServices(db);
	const { pages, items, layouts, shared, settings } = services;

	const publishItem = async (...args: Parameters<typeof items.putDraft>) => {
		const id = await items.putDraft(...args);
		await items.publish(id);
		return id;
	};

	await layouts.saveDraft('main', { siteName: 'Live site' });
	await layouts.publish('main');

	ids.liveSection = await publishItem('sections', 'live-section', { name: 'Live section' });
	ids.news = await publishItem('categories', 'news', { name: 'News', section: ids.liveSection });
	ids.changed = await publishItem('posts', 'changed', { title: 'Live title', category: ids.news });

	const template = {
		title: 'Post',
		layout: 'main',
		blocks: [{ type: 'article', data: {} }],
		collection: 'posts'
	};
	ids.postPage = await pages.saveDraft('/[category]/[slug]', template);
	await pages.publish(ids.postPage);

	const visitors = { filters: ['category'], sort: ['title', '-title'], search: ['title'] };
	const filled = { ...newestFirst, visitors };
	await pages.publish(await pages.saveDraft('/posts', postsPage(filled)));

	ids.shared = (
		await shared.create({ name: 'Join', type: 'cta', data: { title: 'Live join' } })
	).id;
	await shared.publish(ids.shared);
	ids.about = await pages.saveDraft('/about', {
		title: 'Live about',
		layout: 'main',
		blocks: [{ shared: ids.shared }]
	});
	await pages.publish(ids.about);

	// From here on, nothing is published.
	await layouts.saveDraft('main', { siteName: 'Draft site' });
	await shared.saveDraft(ids.shared, { title: 'Draft join' });

	const draftSection = await items.putDraft('sections', 'draft-section', { name: 'Draft section' });
	ids.guides = await items.putDraft('categories', 'guides', {
		name: 'Guides',
		section: draftSection
	});
	await items.saveDraft(ids.changed, { title: 'Draft title', category: ids.guides });
	ids.added = await items.putDraft('posts', 'added', { title: 'Added', category: ids.news });

	const share = async (name: string) =>
		(await shared.create({ name, type: 'cta', data: { title: name } })).id;
	ids.sharedOnPosts = await share('On posts');
	ids.sharedNowhere = await share('Nowhere');
	await pages.saveBlocks(ids.postPage, [
		{ type: 'article', data: {} },
		{ shared: ids.sharedOnPosts }
	]);

	ids.secret = await pages.saveDraft('/secret', { title: 'Secret', layout: 'main', blocks: [] });
	await pages.updateSettings(ids.about, {
		path: '/about',
		title: 'Draft about',
		description: '',
		layout: 'main'
	});
	await pages.saveBlocks(ids.about, [
		{ shared: ids.shared },
		{ type: 'cta', data: { title: 'To a page', href: `page:${ids.secret}#top` } },
		{ type: 'cta', data: { title: 'To an item', href: `item:${ids.added}` } },
		// Not finished yet.
		{ type: 'cta', data: {} }
	]);

	const inSection = (value: string) => ({
		...newestFirst,
		filters: [{ field: 'category.section', is: 'is', value }]
	});
	await pages.saveDraft('/in-draft-section', postsPage(inSection(draftSection)));
	await pages.saveDraft('/in-live-section', postsPage(inSection(ids.liveSection)));

	await pages.publish(
		await pages.saveDraft('/not-found', { title: 'Not found', layout: 'main', blocks: [] })
	);
	const notFound = await pages.saveDraft('/not-found', {
		title: 'Draft not found',
		layout: 'main',
		blocks: []
	});
	await settings.setNotFoundPage(notFound);
	// The newest of all, but without a category it has no address.
	ids.lost = await items.putDraft('posts', 'lost', { title: 'Lost', category: '' });
}, 30_000);

afterAll(() => close?.());

const live = (...args: Parameters<typeof services.pages.getPublished>) =>
	services.pages.getPublished(...args);
const preview = async (...args: Parameters<typeof services.pages.getPreview>) =>
	(await services.pages.getPreview(...args))?.content;

type Page = Awaited<ReturnType<typeof live>>;
type Cards = { items: Record<string, unknown>[]; total: number };

const dataOf = (page: Page) => page?.blocks.map(({ data }) => data);
const cardsOf = (page: Page) => page?.blocks[0]?.data.cards as Cards | undefined;
const titlesOf = (page: Page) => cardsOf(page)?.items.map(({ title }) => title);

describe('what visitors get while there are drafts', () => {
	it('is the live page, layout and shared block', async () => {
		const page = await live('/about');

		expect(page).toMatchObject({
			title: 'Live about',
			layout: { data: { siteName: 'Live site' } }
		});
		expect(dataOf(page)).toEqual([{ title: 'Live join', href: '' }]);
	});

	it('is the live item, at the address with its live category', async () => {
		const page = await live('/news/changed');

		expect(page?.title).toBe('Live title');
		expect(page?.blocks[0]?.data.item).toMatchObject({
			title: 'Live title',
			url: '/news/changed',
			category: { name: 'News', section: { name: 'Live section' } }
		});
		expect(await live('/guides/changed')).toBeUndefined();
	});

	it('is no page or item that was never published', async () => {
		expect(await live('/secret')).toBeUndefined();
		expect(await live('/news/added')).toBeUndefined();
	});

	it('is a list of the live items only', async () => {
		const page = await live('/posts');

		expect(titlesOf(page)).toEqual(['Live title']);
		expect(cardsOf(page)?.total).toBe(1);
		expect(titlesOf(await live('/posts', 1, { search: 'draft' }))).toEqual([]);
		expect(JSON.stringify(page)).not.toMatch(/Guides|Draft|Added/);
	});

	it('is the live page for addresses that lead nowhere, but not at its own address', async () => {
		expect((await services.pages.getNotFound())?.title).toBe('Not found');
		expect(await live('/not-found')).toBeUndefined();
	});
});

describe('getPreview', () => {
	it('shows the drafts of a page, its layout and shared blocks, mistakes included', async () => {
		const page = await preview('/about');

		expect(page).toMatchObject({
			title: 'Draft about',
			layout: { data: { siteName: 'Draft site' } }
		});
		expect(dataOf(page)).toEqual([
			{ title: 'Draft join', href: '' },
			{ title: 'To a page', href: '/secret#top' },
			{ title: 'To an item', href: '/news/added' },
			{ title: '', href: '' }
		]);
	});

	it('finds a page that was never published, and none where there is not even a draft', async () => {
		expect((await preview('/secret'))?.title).toBe('Secret');
		expect(await preview('/nothing')).toBeUndefined();
	});

	it('shows the draft of an item, at the address with the category of its draft', async () => {
		const page = await preview('/guides/changed');

		expect(page?.title).toBe('Draft title');
		expect(page?.blocks[0]?.data.item).toMatchObject({
			title: 'Draft title',
			url: '/guides/changed',
			category: { name: 'Guides', section: { name: 'Draft section' } }
		});
		expect(await preview('/news/changed')).toBeUndefined();
	});

	it('gives an item that was never published the current time', async () => {
		const item = (await preview('/news/added'))?.blocks[0]?.data.item as { publishedAt: Date };

		expect(Math.abs(Date.now() - item.publishedAt.getTime())).toBeLessThan(60_000);
	});

	it('lists drafts, with new items as the newest', async () => {
		const page = await preview('/posts');

		expect(cardsOf(page)?.items).toEqual([
			{ title: 'Lost', category: '', href: '' },
			{ title: 'Added', category: 'News', href: '/news/added' },
			{ title: 'Draft title', category: 'Guides', href: '/guides/changed' }
		]);
		expect(cardsOf(page)?.total).toBe(3);
	});

	it('filters, sorts and searches in drafts', async () => {
		expect(titlesOf(await preview('/posts', 1, { category: 'guides' }))).toEqual(['Draft title']);
		expect(titlesOf(await preview('/posts', 1, { sort: '-title' }))).toEqual([
			'Lost',
			'Draft title',
			'Added'
		]);
		expect(titlesOf(await preview('/posts', 1, { search: 'draft' }))).toEqual(['Draft title']);
		expect(titlesOf(await preview('/posts', 1, { search: 'live' }))).toEqual([]);
	});

	it('filters by a relation of a related item that is not live', async () => {
		expect(titlesOf(await preview('/in-draft-section'))).toEqual(['Draft title']);
		expect(titlesOf(await preview('/in-live-section'))).toEqual(['Added']);
	});

	it('says what to edit', async () => {
		expect(await services.pages.getPreview('/about')).toMatchObject({ page: ids.about });
		expect(await services.pages.getPreview('/about')).not.toHaveProperty('item');
		expect(await services.pages.getPreview('/news/added')).toMatchObject({
			page: ids.postPage,
			item: { id: ids.added, collection: 'posts' }
		});
	});

	it('has nothing past the end of a list', async () => {
		expect(await preview('/posts', 2)).toBeUndefined();
	});

	it('shows the page for addresses that lead nowhere at its own address', async () => {
		expect((await preview('/not-found'))?.title).toBe('Draft not found');
	});

	it('publishes nothing', async () => {
		const rows = await db.select({ slug: items.slug, published: items.published }).from(items);
		const isLive = rows.filter(({ published }) => published).map(({ slug }) => slug);

		expect(isLive.sort()).toEqual(['changed', 'live-section', 'news']);
	});
});

describe('where a draft can be previewed', () => {
	const pagePreview = async (id: string) => (await services.pages.getDraft(id))?.preview;
	const itemPreview = async (id: string) => (await services.items.getDraft(id))?.preview;

	it('is the path of a page, live or not', async () => {
		expect(await pagePreview(ids.about)).toEqual({ path: '/about' });
		expect(await pagePreview(ids.secret)).toEqual({ path: '/secret' });
	});

	it('is the newest item that has an address, for the page of a collection', async () => {
		expect(await pagePreview(ids.postPage)).toEqual({ path: '/news/added' });
	});

	it('is the address that an item has with its draft', async () => {
		expect(await itemPreview(ids.changed)).toEqual({ path: '/guides/changed' });
		expect(await itemPreview(ids.added)).toEqual({ path: '/news/added' });
	});

	it('is nowhere for an item without an address, and says why', async () => {
		expect(await itemPreview(ids.lost)).toEqual({
			problem: 'Its address needs items that it does not point to yet'
		});
		expect(await itemPreview(ids.news)).toEqual({
			problem: 'There is no page to show the items of this collection'
		});
	});

	it('is a page that uses a layout, rather a live one with its own address', async () => {
		expect((await services.layouts.getDraft('main'))?.preview).toEqual({ path: '/about' });
		expect((await services.layouts.getDraft('unused'))?.preview).toEqual({
			problem: 'No page uses this layout yet'
		});
	});

	it('is a page whose draft has a shared block', async () => {
		const target = async (id: string) => (await services.shared.getDraft(id))?.preview;

		expect(await target(ids.shared)).toEqual({ path: '/about' });
		// Only on the page for posts, which shows one of them.
		expect(await target(ids.sharedOnPosts)).toEqual({ path: '/news/added' });
		expect(await target(ids.sharedNowhere)).toEqual({ problem: 'No page has this block yet' });
	});
});
