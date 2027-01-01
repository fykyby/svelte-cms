import type { Component } from 'svelte';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import { block, defineConfig, layout } from '../../core/config.js';
import { defineBlock, defineCollection, defineLayout } from '../../core/definitions.js';
import { array, bool, image, link, text } from '../../core/fields.js';
import { PER_PAGE } from '../../core/pagination.js';
import { NO_FOCUS } from '../../core/search-focus.js';
import type { SeoProblemKind } from '../../core/seo.js';
import type { Database } from '../db/index.js';
import { createItemService } from './items.js';
import { createLayoutService } from './layouts.js';
import { createPageService } from './pages.js';
import { createRedirectService } from './redirects.js';
import { createSearchFocusService } from './search-focus.js';
import { createSeoService, type SeoSite } from './seo.js';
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
	findWithoutAlt: (ids: string[]) =>
		Promise.resolve(new Map(ids.filter((id) => id !== WITH_ALT).map((id) => [id, 'cat-']))),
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
		focus: createSearchFocusService(db),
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
		loginRequired?: boolean;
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

/** What pages answer, by their path. Others have good headings. */
const opened = new Map<string, { status: number; html: string }>();
const open = vi.fn((path: string) =>
	Promise.resolve(opened.get(path) ?? { status: 200, html: '<h1>Title</h1>' })
);
const findContested = vi.fn<SeoSite['findContested']>(() => Promise.resolve({ data: [] }));
const isConnected = vi.fn(() => Promise.resolve(false));
const site: SeoSite = {
	findContested,
	isConnected,
	isAppPath: (path) => Promise.resolve(path === '/app-route'),
	open
};

/** Opens all pages. Until then, only what is quick to find out is in the report. */
const finish = async () => {
	while ((await services.seo.check({ page: 1 }, site)).progress) await services.seo.checkMore(site);
};

/** The problems of what has a label. */
const find = async (label: string, problem?: SeoProblemKind) => {
	for (let page = 1; ; page++) {
		const report = await services.seo.check({ page, problem }, site);
		const result = report.items.find((result) => result.label === label);
		if (result) return result.problems.map(({ text }) => text);
		if (page * PER_PAGE >= report.total) return [];
	}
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
		await publishPage('/members', { title: 'Same', description: '', loginRequired: true });

		const unlinked = 'Nothing on the site links to it';
		expect(await find('/plain')).toEqual(['Same title as /other', 'No description', unlinked]);
		expect(await find('/long')).toEqual([
			'Title may be cut off: 199 characters',
			'Description may be cut off: 199 characters',
			'Same description as /other',
			unlinked
		]);
		expect(await find('/hidden')).toEqual(['Hidden in its settings']);
		expect(await find('/members')).toEqual(['Only for visitors who are logged in']);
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
		expect(await find('/links')).toEqual([
			'Links to addresses that moved: /old (now /moved-to)',
			'Nothing on the site links to it'
		]);
	});

	it('changes titles and descriptions of the draft, and of what is live if asked', async () => {
		const { pages } = services;
		const id = await publishPage('/heads');
		const read = async () => {
			const live = await pages.getPublished('/heads');
			const [draft] = await pages.getHeads([id]);
			return [draft?.title, live?.title, draft?.status, draft?.waits];
		};
		await pages.setHead(id, { title: 'Draft', description: 'New' });
		expect(await read()).toEqual(['Draft', '/heads', 'changed', true]);
		await pages.setHead(id, { title: 'Both', description: 'New' }, true);
		expect(await read()).toEqual(['Both', 'Both', 'published', false]);

		// It doesn't put a draft live.
		await pages.unpublish(id);
		await pages.setHead(id, { title: 'Offline', description: '' }, true);
		expect(await read()).toEqual(['Offline', undefined, 'draft', false]);
		await pages.delete(id);
	});

	it('checks where redirects lead', async () => {
		await publishPage('/end');
		await publishPage('/news/[slug]', { collection: 'jobs' });
		const save = (from: string, to: string, type: 'permanent' | 'temporary' = 'permanent') =>
			services.redirects.save({ from, to, type });
		await save('/r/good', '/end?a=1#b');
		await save('/r/away', 'https://else.test/');
		await save('/r/app', '/app-route');
		await save('/r/file', '/files/menu.pdf');
		await save('/r/first', '/r/good');
		await save('/r/lost', '/r/nowhere');
		await save('/r/lost-later', '/r/lost');
		await save('/r/paused', '/end', 'temporary');
		await save('/r/to-paused', '/r/paused');
		await save('/r/all/[slug]', '/news/[slug]');
		await save('/r/older/[slug]', '/r/all/[slug]');
		await save('/r/oldest/[slug]', '/r/gone/[slug]');
		await save('/w/good/*', '/news/*');
		await save('/w/lost/*', '/w/nowhere/*');
		await save('/?p=1', '/w/nowhere');
		await services.redirects.save({ from: '/r/removed', to: '', type: 'gone' });
		await save('/r/to-removed', '/r/removed');

		for (const path of [
			'good',
			'away',
			'app',
			'file',
			'paused',
			'to-paused',
			'all/[slug]',
			'removed'
		]) {
			expect(await find(`/r/${path}`)).toEqual([]);
		}
		expect(await find('/w/good/*')).toEqual([]);
		expect(await find('/w/lost/*')).toEqual(['Leads nowhere: /w/nowhere/*']);
		expect(await find('/?p=1')).toEqual(['Leads nowhere: /w/nowhere']);
		expect(await services.redirects.resolve('/w/lost/a/b')).toMatchObject({
			href: '/w/nowhere/a/b'
		});
		const resolve = (address: string) =>
			services.redirects.resolveQuery(new URL(address, 'https://site.test'));
		expect(await resolve('/?p=1&x=2')).toMatchObject({ href: '/w/nowhere' });
		expect(await resolve('/?p=2')).toBeUndefined();
		expect(await resolve('/%?p=1')).toBeUndefined();
		expect(await find('/r/first')).toEqual(['Leads to another redirect. Send it straight to /end']);
		expect(await find('/r/to-removed')).toEqual(['Leads nowhere: /r/removed']);
		expect(await find('/r/lost')).toEqual(['Leads nowhere: /r/nowhere']);
		expect(await find('/r/lost-later')).toEqual(['Leads nowhere: /r/nowhere']);
		expect(await find('/r/older/[slug]')).toEqual(['Leads to another redirect']);
		expect(await find('/r/oldest/[slug]')).toEqual(['Leads nowhere: /r/gone/[slug]']);

		await publishPage('/through', { blocks: ['/r/lost', '/r/paused'].map((href) => toHero(href)) });
		expect(await find('/through')).toEqual([
			'Links that lead nowhere: /r/lost',
			'Nothing on the site links to it'
		]);
		await services.pages.delete(await publishPage('/news/[slug]', { collection: 'jobs' }));
	});

	it('opens pages to check their headings, and remembers them until something changes', async () => {
		await publishPage('/headings/none');
		await publishPage('/headings/fails');
		await publishPage('/headings/closed');
		await publishPage('/headings/hidden', { index: false });
		for (const path of ['none', 'hidden']) {
			opened.set(`/headings/${path}`, { status: 200, html: '<h2>Title</h2>' });
		}
		opened.set('/headings/fails', { status: 500, html: '' });
		opened.set('/headings/closed', { status: 503, html: '<h1>Maintenance</h1>' });

		open.mockClear();
		const before = await services.seo.check({ page: 1 }, site);
		expect(before.progress).toMatchObject({ opened: 0 });
		expect(before.counts).toMatchObject({ headings: 0, errors: 0 });
		expect(open).not.toHaveBeenCalled();

		await finish();
		const report = await services.seo.check({ page: 1, problem: 'headings' }, site);
		expect(report.counts).toMatchObject({ headings: 1, errors: 1 });
		expect(report.progress).toBeUndefined();
		expect(report.unopened).toBe(1);
		// They are there without a filter, too.
		expect(await find('/headings/none')).toContain('No main heading (H1)');
		expect(await find('/headings/fails')).toContain("The page doesn't open: error 500");
		expect(open).not.toHaveBeenCalledWith('/headings/hidden');
		expect(open).toHaveBeenCalledTimes(before.progress?.pages ?? 0);

		// Drafts don't change what visitors see.
		await services.pages.saveDraft('/headings/draft', { title: 'A', layout: 'main', blocks: [] });
		expect((await services.seo.check({ page: 1 }, site)).progress).toBeUndefined();
		await publishPage('/headings/new');
		expect((await services.seo.check({ page: 1 }, site)).progress).toMatchObject({ opened: 0 });
	});

	it('checks the drafts as if they were published', async () => {
		const draft = (path: string, description: string, blocks: Blocks = []) =>
			services.pages.saveDraft(path, { title: path, description, layout: 'main', blocks });
		const changed = await publishPage('/drafts/changed', { description: '' });
		await draft('/drafts/changed', 'What it says now');
		const fresh = await draft('/drafts/new', '', [toHero('/drafts/changed')]);
		await draft('/drafts/linking', 'Leads to a draft', [toHero(`page:${fresh}`)]);
		await services.items.putDraft('jobs', 'draft-job', { title: 'Draft job' });

		const read = async (drafts: boolean) => {
			const all = [];
			for (let page = 1; ; page++) {
				const report = await services.seo.check({ page, drafts }, site);
				all.push(...report.items);
				if (page * PER_PAGE >= report.total) break;
			}
			return new Map(
				all.map(({ label, hasChanges, problems }) => [
					label,
					{ hasChanges, problems: problems.map(({ text }) => text) }
				])
			);
		};
		const live = await read(false);
		expect(live.get('/drafts/changed')?.problems).toContain('No description');
		expect(live.get('/drafts/changed')?.hasChanges).toBe(true);
		expect(live.has('/drafts/new')).toBe(false);

		const drafts = await read(true);
		// It is linked and has a description in the drafts.
		expect(drafts.has('/drafts/changed')).toBe(false);
		// The link to it works, as it has an address.
		expect(drafts.get('/drafts/new')).toEqual({ hasChanges: true, problems: ['No description'] });
		expect(drafts.get('/drafts/linking')?.problems).toEqual(['Nothing on the site links to it']);

		// Both are remembered, and saving a draft only starts one of them again.
		await finish();
		await services.seo.checkMore(site, true);
		const getOpened = async (drafts: boolean) =>
			(await services.seo.check({ page: 1, drafts }, site)).progress?.opened;
		expect(await getOpened(true)).toBeUndefined();
		await services.pages.setHead(changed, { title: 'Changed', description: 'Again' });
		expect(await getOpened(true)).toBe(0);
		expect(await getOpened(false)).toBeUndefined();
	});

	it('opens pages to check their texts', async () => {
		const page = await publishPage('/texts/page', { title: 'Our bakery' });
		await publishPage('/texts/no-focus');
		const long = `We ${'really '.repeat(30)}bake.`;
		for (const path of ['page', 'no-focus']) {
			opened.set(`/texts/${path}`, { status: 200, html: `<h1>Bakery</h1><p>${long}</p>` });
		}
		await services.focus.save(
			{ kind: 'page', id: page },
			{ ...NO_FOCUS, phrase: 'rye bread', intent: 'find' }
		);

		await finish();
		expect(await find('/texts/page', 'readability')).toContainEqual(
			expect.stringMatching(/^1 sentence with more than 25 words: “We really/)
		);
		const missing = "“rye bread” isn't in the title, description, headings or start of the text";
		expect(await find('/texts/page')).toContain(missing);
		expect((await find('/texts/no-focus', 'phrases')).join()).toBe('');

		// Other phrases don't need the pages to be opened again.
		open.mockClear();
		await services.focus.save({ kind: 'page', id: page }, { ...NO_FOCUS, phrase: 'bakery' });
		expect(await find('/texts/page')).not.toContain(missing);
		await finish();
		expect(open).not.toHaveBeenCalled();
	});

	it('finds pages that compete for a phrase', async () => {
		const save = async (path: string, phrase: string, more: string[] = [], index = true) => {
			const id = await publishPage(path, { index });
			await services.focus.save({ kind: 'page', id }, { ...NO_FOCUS, phrase, more });
		};
		await save('/compete/one', 'wedding cakes', ['birthday cakes']);
		await save('/compete/two', 'Cake for a wedding');
		await save('/compete/three', 'birthday cake');
		await save('/compete/hidden', 'wedding cake', [], false);
		const same = 'Same main phrase as /compete/two: “wedding cakes”';
		const more = '“birthday cakes” is the main phrase of /compete/three';

		findContested.mockClear();
		expect(await find('/compete/one')).toEqual(expect.arrayContaining([same, more]));
		expect(findContested).not.toHaveBeenCalled();
		expect(await find('/compete/hidden')).toEqual(['Hidden in its settings']);

		isConnected.mockResolvedValue(true);
		findContested.mockResolvedValue({
			data: [{ phrase: 'party cake', paths: ['/compete/three', '/compete/one'] }]
		});
		await finish();
		expect(await find('/compete/three')).toContain(
			'For “party cake”, Google also shows /compete/one'
		);

		findContested.mockResolvedValue({ problem: 'Too many requests' });
		await publishPage('/compete/later');
		await finish();
		const report = await services.seo.check({ page: 1, problem: 'overlap' }, site);
		expect(report).toMatchObject({ googleProblem: 'Too many requests', counts: { overlap: 2 } });
		isConnected.mockResolvedValue(false);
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
		const report = await services.seo.check({ page: 1, problem: 'hidden' }, site);

		expect(report.total).toBe(report.counts.hidden);
		expect(report.items.map(({ label }) => label)).toEqual([
			'/compete/hidden',
			'/headings/hidden',
			'/hidden',
			'/jobs/[slug]',
			'/members',
			'/posts/secret'
		]);
		expect(report.counts.links).toBeGreaterThan(0);
	});
});

describe('search focus', () => {
	it('is saved apart from the draft, and not copied', async () => {
		const { pages, items, focus } = services;
		const id = await publishPage('/focus');
		const target = { kind: 'page', id } as const;
		const before = await pages.getDraft(id);
		expect(await focus.get(target)).toEqual(NO_FOCUS);
		await focus.save(target, { phrase: 'bread', more: ['rolls', 'bread', 'rolls'], intent: 'act' });
		expect(await focus.get(target)).toEqual({ phrase: 'bread', more: ['rolls'], intent: 'act' });

		const after = await pages.getDraft(id);
		expect([after?.status, after?.revision]).toEqual(['published', before?.revision]);
		expect(JSON.stringify(await pages.getPublished('/focus'))).not.toContain('rolls');
		const copy = await pages.duplicate(id, {
			path: '/focus-copy',
			title: 'Copy',
			description: '',
			layout: 'main',
			index: true,
			loginRequired: false,
			skipCache: false,
			image: ''
		});
		expect(await focus.get({ kind: 'page', id: copy })).toEqual(NO_FOCUS);

		const item = await items.putDraft('jobs', 'baker', { title: 'Baker' });
		await focus.save({ kind: 'item', id: item }, { ...NO_FOCUS, phrase: 'baker' });
		expect(await focus.get({ kind: 'item', id: item })).toMatchObject({ phrase: 'baker' });
		await focus.save({ kind: 'item', id: item }, NO_FOCUS);
		expect(await focus.get({ kind: 'item', id: item })).toEqual(NO_FOCUS);
		await expect(focus.save({ kind: 'item', id }, NO_FOCUS)).rejects.toThrow('no longer exists');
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
