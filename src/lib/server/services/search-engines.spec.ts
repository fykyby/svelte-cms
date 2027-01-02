import { eq } from 'drizzle-orm';
import type { Component } from 'svelte';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import { block, defineConfig, layout } from '../../core/config.js';
import { defineBlock, defineCollection, defineLayout } from '../../core/definitions.js';
import { array, bool, image, text } from '../../core/fields.js';
import { relation } from '../../core/relations.js';
import type { Database } from '../db/index.js';
import { items as itemsTable, media as mediaTable } from '../db/schema.js';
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
	fields: {
		title: text({ required: true }),
		category: relation(categories, { required: true }),
		cover: image()
	},
	structuredData: ({ title, cover }, { url, toUrl, owner }) => ({
		'@type': 'Article',
		headline: title,
		image: cover && toUrl(cover.src),
		url,
		publisher: owner
	}),
	page: ({ title, category, cover }) => {
		if (title === 'Broken') throw new Error('Broken');
		return { title, index: !category?.secret, image: cover };
	}
});
const jobs = defineCollection({
	name: 'jobs',
	label: 'Jobs',
	fields: { title: text({ required: true }) }
});
const faq = defineBlock({
	name: 'faq',
	label: 'FAQ',
	fields: { question: text() },
	structuredData: ({ question }) => {
		if (question === 'Broken') throw new Error('Broken');
		return { '@type': 'FAQPage', name: question };
	}
});
const cards = defineBlock({
	name: 'cards',
	label: 'Cards',
	fields: { cards: array({ title: text() }, { paginate: true }) }
});

/** Nothing is rendered here. */
const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
const config = defineConfig({
	blocks: [block(cards, component), block(faq, component)],
	layouts: [layout(defineLayout({ name: 'main', label: 'Main', fields: {} }), component)],
	collections: [categories, posts, jobs]
});

/** Every id is one of an image. */
const media = {
	getFiles: (ids: string[]) =>
		Promise.resolve(
			new Map(
				ids.map((id) => [
					id,
					{
						url: '',
						name: id,
						type: 'image/webp',
						size: 1,
						image: {
							src: `/_/media/${id}/1280.webp`,
							srcset: `/_/media/${id}/1280.webp 1280w, /_/media/${id}/2560.webp 2560w`,
							width: 2560,
							height: 1440,
							alt: `Alt ${id.slice(0, 1)}`
						}
					}
				])
			)
		)
};
/** The code of the service account. */
let tagCode: string | undefined;

const createServices = (db: Database) => ({
	pages: createPageService(db, config, media),
	items: createItemService(db, config),
	settings: createSiteSettingsService(db),
	searchEngines: createSearchEngineService(
		db,
		config,
		media,
		createSiteSettingsService(db),
		{ getTagCode: () => Promise.resolve(tagCode) },
		'https://site.test'
	)
});

let db: Database;
let close: () => Promise<void>;
let services: ReturnType<typeof createServices>;

const publishPage = async (
	path: string,
	input: { index?: boolean; loginRequired?: boolean; image?: string; collection?: string } = {}
) => {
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

	it('leaves out what visitors have to log in for', async () => {
		const id = await publishPage('/members', { loginRequired: true });
		expect(await listPaths()).not.toContain('/members');
		// Whoever sends it to a browser has to know.
		expect((await services.pages.getPublished('/members'))?.loginRequired).toBe(true);
		expect(await services.pages.listLive('/members')).toMatchObject([{ loginRequired: true }]);
		expect((await services.pages.getPublished('/'))?.loginRequired).toBe(false);

		// It waits until the page is published, like the other settings.
		const draft = await services.pages.getDraft(id);
		if (!draft) throw new Error('There is no such page');
		await services.pages.updateSettings(id, { ...draft, loginRequired: false });
		expect((await services.pages.getDraft(id))?.status).toBe('changed');
		expect((await services.pages.getPublished('/members'))?.loginRequired).toBe(true);
		await services.pages.publish(id);
		expect(await listPaths()).toContain('/members');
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

describe('describePage', () => {
	const describePage = async (path: string) => {
		const page = await services.pages.getPublished(path);
		if (!page) throw new Error(`There is no page at ${path}`);
		const metadata = await services.searchEngines.describePage(page);
		const { '@graph': graph } = JSON.parse(metadata.structuredData ?? '{"@graph":[]}') as {
			'@graph': Record<string, unknown>[];
		};
		return { ...metadata, find: (type: string) => graph.find((part) => part['@type'] === type) };
	};
	const addImage = async () => {
		const id = crypto.randomUUID();
		await db
			.insert(mediaTable)
			.values({ id, folder: id, name: 'Image', widths: [1280, 2560], size: 1 });
		return id;
	};

	it('says nothing about the site until it has a name', async () => {
		const { siteName, find, verification, image } = await describePage('/');
		expect({ siteName, verification, image }).toEqual({
			siteName: '',
			verification: [],
			image: undefined
		});
		expect(find('WebSite')).toBeUndefined();
	});

	it('leads from the home page to an item, past what has no page', async () => {
		const names = async (path: string) => {
			const trail = (await describePage(path)).find('BreadcrumbList');
			return (trail?.itemListElement as { name: string; item: string }[] | undefined)?.map(
				({ name, item }) => [name, item]
			);
		};

		expect(await names('/')).toBeUndefined();
		expect(await names('/über-uns')).toEqual([
			['Home', 'https://site.test/'],
			['/über-uns', 'https://site.test/%C3%BCber-uns']
		]);
		// There is no page at `/secret`.
		expect(await names('/secret/classified')).toEqual([
			['Home', 'https://site.test/'],
			['Classified', 'https://site.test/secret/classified']
		]);

		// Layouts get the same, with links. Drafts are only in previews.
		const draft = await services.pages.saveDraft('/secret', {
			title: 'Soon',
			layout: 'main',
			blocks: []
		});
		const links = [
			{ title: 'Home', href: '/' },
			{ title: 'Classified', href: '/secret/classified' }
		];
		expect((await services.pages.getPublished('/secret/classified'))?.breadcrumbs).toEqual(links);
		expect((await services.pages.getPreview('/secret/classified'))?.content.breadcrumbs).toEqual([
			links[0],
			{ title: 'Soon', href: '/secret' },
			links[1]
		]);
		expect((await services.pages.getPublished('/'))?.breadcrumbs).toEqual([]);
		await services.pages.delete(draft);

		await services.settings.setHomeLabel('Start');
		expect((await names('/secret/classified'))?.[0]).toEqual(['Start', 'https://site.test/']);
		await services.settings.setHomeLabel('');
		expect((await names('/secret/classified'))?.[0]).toEqual(['Home', 'https://site.test/']);

		// An item can be above another one.
		const id = await publishPage('/[slug]', { collection: 'categories' });
		expect((await names('/secret/classified'))?.[1]).toEqual([
			'Secret',
			'https://site.test/secret'
		]);
		await services.pages.delete(id);
	});

	it('describes the site, its owner and the item', async () => {
		const [logo, cover] = [await addImage(), await addImage()];
		await services.settings.setIdentity(
			{
				name: 'Site </script>',
				kind: 'Organization',
				email: 'hi@site.test',
				phone: '',
				profiles: ['https://social.test/site']
			},
			logo
		);
		await publishItem('posts', 'covered', {
			title: 'Covered',
			category: (await db.select().from(itemsTable).where(eq(itemsTable.slug, 'news')))[0]?.id,
			cover
		});
		const page = await describePage('/news/covered');

		expect(page.structuredData).not.toContain('<');
		expect(page.find('Organization')).toEqual({
			'@type': 'Organization',
			'@id': 'https://site.test/#owner',
			name: 'Site </script>',
			url: 'https://site.test/',
			logo: `https://site.test/_/media/${logo}/2560.webp`,
			email: 'hi@site.test',
			sameAs: ['https://social.test/site']
		});
		expect(page.find('WebSite')).toMatchObject({ inLanguage: 'en' });
		expect(page.find('Article')).toEqual({
			'@type': 'Article',
			headline: 'Covered',
			image: `https://site.test/_/media/${cover}/1280.webp`,
			url: 'https://site.test/news/covered',
			publisher: { '@id': 'https://site.test/#owner' }
		});
		expect(page.image?.url).toBe(`https://site.test/_/media/public/${cover}/share.jpg`);
	});

	it('takes the image of the page before that of the site', async () => {
		const [own, site] = [await addImage(), await addImage()];
		await services.settings.setShareImage(site);
		const id = await publishPage('/with-image', { image: own });

		expect((await describePage('/with-image')).image).toEqual({
			url: `https://site.test/_/media/public/${own}/share.jpg`,
			alt: `Alt ${own.slice(0, 1)}`,
			size: { width: 1200, height: 630 }
		});
		expect((await describePage('/')).image?.url).toContain(site);
		await services.pages.delete(id);
	});

	it('describes blocks, and leaves out those whose code fails', async () => {
		const { pages } = services;
		const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
		await pages.publish(
			await pages.saveDraft('/faq', {
				title: 'FAQ',
				layout: 'main',
				blocks: [
					{ type: 'faq', data: { question: 'Broken' } },
					{ type: 'faq', data: { question: 'Why?' } }
				]
			})
		);

		expect((await describePage('/faq')).find('FAQPage')?.name).toBe('Why?');
		expect(errors).toHaveBeenCalledOnce();
		errors.mockRestore();
	});

	it('has the verification codes only on the home page', async () => {
		await services.settings.setVerification({ google: 'abc', bing: '' });

		expect((await describePage('/')).verification).toEqual([
			{ name: 'google-site-verification', content: 'abc' }
		]);
		expect((await describePage('/über-uns')).verification).toEqual([]);

		// The service account has one of its own.
		tagCode = 'def';
		expect((await describePage('/')).verification.map(({ content }) => content)).toEqual([
			'abc',
			'def'
		]);
		tagCode = 'abc';
		expect((await describePage('/')).verification).toHaveLength(1);
		tagCode = undefined;
	});
});
