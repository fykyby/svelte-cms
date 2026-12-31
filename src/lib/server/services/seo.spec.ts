import type { Component } from 'svelte';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import { block, defineConfig, layout } from '../../core/config.js';
import { defineBlock, defineCollection, defineLayout } from '../../core/definitions.js';
import { array, bool, image, link, text } from '../../core/fields.js';
import type { SeoProblemKind } from '../../core/seo.js';
import type { Database } from '../db/index.js';
import { createItemService } from './items.js';
import { createLayoutService } from './layouts.js';
import { createPageService } from './pages.js';
import { createRedirectService } from './redirects.js';
import { createSeoService } from './seo.js';
import { createSharedBlockService } from './shared-blocks.js';

const posts = defineCollection({
	name: 'posts',
	label: 'Posts',
	fields: { title: text({ required: true }), summary: text(), href: link(), hidden: bool() },
	page: ({ title, summary, hidden }) => {
		if (title === 'Failing') throw new Error('Failing');
		return { title, description: summary, index: !hidden };
	}
});
const jobs = defineCollection({
	name: 'jobs',
	label: 'Jobs',
	fields: { title: text({ required: true }) }
});
const hero = defineBlock({
	name: 'hero',
	label: 'Hero',
	fields: { href: link(), picture: image() }
});
const cards = defineBlock({
	name: 'cards',
	label: 'Cards',
	fields: { cards: array({ title: text() }) }
});

/** Nothing is rendered here. */
const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
const config = defineConfig({
	blocks: [block(hero, component), block(cards, component)],
	layouts: [
		layout(defineLayout({ name: 'main', label: 'Main', fields: { menu: link() } }), component)
	],
	collections: [posts, jobs]
});

const NO_ALT = '11111111-1111-4111-8111-111111111111';
const WITH_ALT = '22222222-2222-4222-8222-222222222222';
const media = {
	getFiles: (ids: string[]) =>
		Promise.resolve(
			new Map(
				ids.map((id) => {
					const alt = id === WITH_ALT ? 'A cat' : '';
					const image = { src: '', srcset: '', width: 1, height: 1, alt };
					return [id, { url: '', name: `cat-${alt}`, type: 'image/webp', size: 1, image }];
				})
			)
		)
};

const createServices = (db: Database) => {
	const redirects = createRedirectService(db, config);
	return {
		pages: createPageService(db, config, media),
		items: createItemService(db, config),
		layouts: createLayoutService(db, config),
		sharedBlocks: createSharedBlockService(db, config),
		redirects,
		seo: createSeoService(db, config, media, redirects, 'https://site.test')
	};
};

let close: () => Promise<void>;
let services: ReturnType<typeof createServices>;

type Blocks = Parameters<(typeof services)['pages']['saveDraft']>[1]['blocks'];

const describeAs = (path: string) => `What ${path} is about`;
const publishPage = async (
	path: string,
	{
		blocks = [],
		...input
	}: {
		title?: string;
		description?: string;
		index?: boolean;
		collection?: string;
		blocks?: Blocks;
	} = {}
) => {
	const id = await services.pages.saveDraft(path, {
		title: path,
		description: describeAs(path),
		layout: 'main',
		blocks,
		...input
	});
	await services.pages.publish(id);
	return id;
};
const publishItem = async (collection: string, slug: string, data: Record<string, unknown>) => {
	const id = await services.items.putDraft(collection, slug, data);
	await services.items.publish(id);
	return id;
};
const toHero = (href: string, picture = '') => ({ type: 'hero', data: { href, picture } });

/** The problems of what has a label. */
const find = async (label: string, problem?: SeoProblemKind) => {
	const { items } = await services.seo.check({ page: 1, problem }, (path) =>
		Promise.resolve(path === '/app-route')
	);
	return items.find((result) => result.label === label)?.problems.map(({ text }) => text) ?? [];
};

beforeAll(async () => {
	const connection = await connectUnitDatabase('seo');
	close = connection.close;
	services = createServices(connection.db);
	await publishPage('/');
});
afterAll(() => close());

describe('check', () => {
	it('checks titles and descriptions, but not those that are hidden', async () => {
		const long = 'word '.repeat(40).trim();
		await publishPage('/plain', { title: 'Same', description: '' });
		await publishPage('/other', { title: 'same ', description: long });
		await publishPage('/long', { title: long, description: long });
		await publishPage('/hidden', { title: 'Same', description: '', index: false });

		const unlinked = 'Nothing on the site links to it';
		expect(await find('/plain')).toEqual(['Same title as /other', 'No description', unlinked]);
		expect(await find('/long')).toEqual([
			'Title may be cut off: 199 characters',
			'Description may be cut off: 199 characters',
			'Same description as /other',
			unlinked
		]);
		expect(await find('/hidden')).toEqual(['Hidden in its settings']);
	});

	it('follows links, wherever they are', async () => {
		const target = await publishPage('/target');
		const draft = await services.pages.saveDraft('/draft', {
			title: 'Not ready',
			layout: 'main',
			blocks: []
		});
		await services.redirects.save({ from: '/old', to: '/moved-to', type: 'permanent' });
		await publishPage('/moved-to');
		await publishPage('/typed');
		await publishPage('/links', {
			blocks: [
				`page:${target}#team`,
				'/old',
				'https://site.test/typed/?a=1',
				'https://else.test/nope',
				'#here',
				'mailto:hi@site.test',
				'/app-route',
				'/files/menu.pdf',
				'/_/admin',
				'/links'
			].map((href) => toHero(href))
		});
		await publishPage('/broken', {
			blocks: [
				toHero('/nowhere'),
				toHero('/nowhere#again'),
				toHero(`page:${draft}`),
				toHero(`item:${NO_ALT}`)
			]
		});

		expect(await find('/links', 'links')).toEqual([]);
		expect(await find('/broken', 'links')).toContain(
			'Links that lead nowhere: /nowhere, “Not ready” (not live), one that was deleted'
		);
		for (const path of ['/target', '/moved-to', '/typed']) expect(await find(path)).toEqual([]);
		// Its own link doesn't count.
		expect(await find('/links')).toEqual(['Nothing on the site links to it']);
	});

	it('checks layouts and shared blocks once, for themselves', async () => {
		await services.layouts.saveDraft('main', { menu: '/not-there' });
		await services.layouts.publish('main');
		const { id: shared } = await services.sharedBlocks.create({
			name: 'Banner',
			type: 'hero',
			data: { href: '/lost', picture: WITH_ALT }
		});
		await publishPage('/with-shared', { blocks: [toHero('', NO_ALT), { shared }] });

		expect(await find('Main')).toEqual(['Links that lead nowhere: /not-there']);
		expect(await find('Banner')).toEqual(['Links that lead nowhere: /lost']);
		expect(await find('/with-shared')).toEqual([
			'Images without alt text: cat-',
			'Nothing on the site links to it'
		]);
	});

	it('checks items as their pages show them', async () => {
		await publishPage('/posts/[slug]', { collection: 'posts', description: '' });
		await publishItem('posts', 'good', { title: 'Good', summary: 'All about it', href: '/lost' });
		await publishItem('posts', 'secret', { title: 'Secret', hidden: true });
		await publishItem('posts', 'failing', { title: 'Failing' });

		expect(await find('/posts/good')).toEqual([
			'Links that lead nowhere: /lost',
			'Nothing on the site links to it'
		]);
		expect(await find('/posts/secret')).toEqual(['Hidden in its own fields']);
		expect((await find('/posts/failing'))[0]).toContain('fails');

		// A list of them has links to all.
		await publishPage('/blog', {
			blocks: [
				{
					type: 'cards',
					data: {},
					connections: { cards: { collection: 'posts', fields: { title: { from: 'title' } } } }
				}
			]
		});
		expect(await find('/posts/good', 'unlinked')).toEqual([]);
	});

	it('knows the pages of a hidden collection', async () => {
		await publishPage('/jobs/[slug]', { collection: 'jobs', index: false });
		await publishItem('jobs', 'cook', { title: 'Cook' });
		await publishPage('/to-job', { blocks: [toHero('/jobs/cook')] });

		expect(await find('/jobs/[slug]')).toEqual(['All of its items are hidden']);
		expect(await find('/jobs/cook')).toEqual([]);
		expect(await find('/to-job', 'links')).toEqual([]);
	});

	it('counts each problem, whichever is asked for', async () => {
		const report = await services.seo.check({ page: 1, problem: 'hidden' }, () =>
			Promise.resolve(false)
		);

		expect(report.total).toBe(report.counts.hidden);
		expect(report.items.map(({ label }) => label)).toEqual([
			'/hidden',
			'/jobs/[slug]',
			'/posts/secret'
		]);
		expect(report.counts.links).toBeGreaterThan(0);
	});
});

describe('findGone', () => {
	it('is the path of what was live, unless something else answers there', async () => {
		const { pages, items, redirects } = services;
		const page = await publishPage('/leaving');
		expect(await redirects.findGone(await pages.unpublish(page))).toBe('/leaving');
		// Now it is only a draft.
		expect(await redirects.findGone(await pages.delete(page))).toBeUndefined();

		const again = await publishPage('/leaving');
		await pages.unpublish(again);
		await redirects.save({ from: '/leaving', to: '/', type: 'temporary' });
		await pages.publish(again);
		expect(await redirects.findGone(await pages.delete(again))).toBeUndefined();

		const post = await publishItem('posts', 'leaving', { title: 'Leaving' });
		const hiding = await publishPage('/posts/leaving');
		expect(await redirects.findGone(await pages.delete(hiding))).toBeUndefined();
		expect(await redirects.findGone(await items.delete(post))).toBe('/posts/leaving');
	});
});
