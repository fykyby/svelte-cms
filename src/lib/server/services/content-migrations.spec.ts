import { eq } from 'drizzle-orm';
import type { Component } from 'svelte';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import { block, defineConfig, layout } from '../../core/config.js';
import type { PageBlock } from '../../core/content.js';
import { defineBlock, defineCollection, defineLayout } from '../../core/definitions.js';
import { select, text } from '../../core/fields.js';
import { closeConnection, openServices } from '../cms.js';
import { items, layouts, pages, sharedBlocks } from '../db/schema.js';
import { migrateSavedContent } from './content-migrations.js';
import { createPageService } from './pages.js';

const rename = { title: 'heading' };
const cta = defineBlock({
	name: 'cta',
	label: 'CTA',
	fields: { heading: text() },
	settings: { align: select(['left', 'center']) },
	migrations: {
		2: {
			rename,
			data(data) {
				if (data.heading === 'Broken') throw new Error('Broken');
				return data;
			},
			settings: ({ centered }) => (centered ? { align: 'center' } : {})
		}
	}
});
const plain = defineBlock({ name: 'plain', label: 'Plain', fields: { heading: text() } });
const main = defineLayout({
	name: 'main',
	label: 'Main',
	fields: { heading: text() },
	migrations: { 2: { rename } }
});
const posts = defineCollection({
	name: 'posts',
	label: 'Posts',
	fields: { heading: text() },
	migrations: { 2: { rename } }
});
const notes = defineCollection({ name: 'notes', label: 'Notes', fields: { heading: text() } });

const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
const config = defineConfig({
	blocks: [block(cta, component), block(plain, component)],
	layouts: [layout(main, component)],
	collections: [posts, notes]
});

const old = (title: string) => ({ version: 1, data: { title } });
const current = (heading: string) => ({ version: 2, data: { heading } });
const own = (id: string, content: object, type = 'cta') => ({ id, type, ...content }) as PageBlock;
const page = (blocks: PageBlock[]) => ({ title: 'Page', layout: 'main', blocks });
const LONG_AGO = new Date('2020-01-01T00:00:00Z');

let connection: Awaited<ReturnType<typeof connectUnitDatabase>>;
let db: typeof connection.db;

beforeAll(async () => {
	connection = await connectUnitDatabase('content_migrations');
	db = connection.db;
}, 30_000);

beforeEach(async () => {
	for (const table of [pages, sharedBlocks, layouts, items]) await db.delete(table);
});

afterAll(() => connection?.close());

async function addPage(draft: PageBlock[], published: PageBlock[] | null = null) {
	const [row] = await db
		.insert(pages)
		.values({
			path: `/${crypto.randomUUID()}`,
			draft: page(draft),
			published: published && page(published),
			updatedAt: LONG_AGO
		})
		.returning({ id: pages.id });
	return row?.id ?? '';
}

const getPage = async (id: string) => (await db.select().from(pages).where(eq(pages.id, id)))[0];

it('migrates drafts and what is live, without changing any dates', async () => {
	const [shared] = await db
		.insert(sharedBlocks)
		.values({ name: 'Shared', draft: { type: 'cta', ...old('Draft') }, updatedAt: LONG_AGO })
		.returning({ id: sharedBlocks.id });
	await db
		.insert(layouts)
		.values({ name: 'main', draft: old('Same'), published: old('Same'), updatedAt: LONG_AGO });
	await db.insert(items).values([
		{
			collection: 'posts',
			slug: 'a',
			draft: old('New'),
			published: old('Live'),
			updatedAt: LONG_AGO
		},
		{ collection: 'notes', slug: 'a', draft: old('Note'), updatedAt: LONG_AGO }
	]);
	const id = await addPage(
		[
			own('a', { ...old('New'), settings: { centered: true } }),
			own('b', old('Plain'), 'plain'),
			own('c', old('Gone'), 'gone'),
			{ id: 'd', shared: shared?.id ?? '', settings: { centered: true } }
		],
		[own('a', old('Live'))]
	);

	await migrateSavedContent(db, config);

	expect(await getPage(id)).toMatchObject({
		draft: page([
			own('a', { ...current('New'), settings: { align: 'center' } }),
			own('b', old('Plain'), 'plain'),
			own('c', old('Gone'), 'gone'),
			{ id: 'd', shared: shared?.id ?? '', version: 2, settings: { align: 'center' } }
		]),
		published: page([own('a', current('Live'))]),
		revision: 2,
		updatedAt: LONG_AGO
	});
	expect(await db.select().from(sharedBlocks)).toMatchObject([
		{ draft: { type: 'cta', ...current('Draft') }, published: null, updatedAt: LONG_AGO }
	]);
	expect(await db.select().from(layouts)).toMatchObject([
		{ draft: current('Same'), published: current('Same'), revision: 2, updatedAt: LONG_AGO }
	]);
	expect(await db.select().from(items).orderBy(items.collection)).toMatchObject([
		{ collection: 'notes', draft: old('Note'), revision: 1 },
		{ draft: current('New'), published: current('Live'), revision: 2, updatedAt: LONG_AGO }
	]);
});

it('finds content of which only the live version or a shared block is outdated', async () => {
	const live = await addPage([own('a', current('New'))], [own('a', old('Live'))]);
	const [shared] = await db
		.insert(sharedBlocks)
		.values({ name: 'Shared', draft: { type: 'cta', ...current('Draft') } })
		.returning({ id: sharedBlocks.id });
	const reference = { id: 'a', shared: shared?.id ?? '', settings: { centered: true } };
	const withShared = await addPage([reference]);

	await migrateSavedContent(db, config);

	expect(await getPage(live)).toMatchObject({
		published: page([own('a', current('Live'))]),
		// Nothing about the draft changed.
		revision: 1
	});
	expect((await getPage(withShared))?.draft.blocks).toEqual([
		{ ...reference, version: 2, settings: { align: 'center' } }
	]);
});

it('does everything once, also with several servers and many items', async () => {
	await db.insert(items).values(
		Array.from({ length: 250 }, (_, index) => ({
			collection: 'posts',
			slug: `post-${index}`,
			draft: old(`Post ${index}`)
		}))
	);

	await Promise.all([1, 2, 3].map(() => migrateSavedContent(db, config)));
	await migrateSavedContent(db, config);

	const rows = await db.select().from(items);
	expect(rows).toHaveLength(250);
	for (const { slug, draft, revision } of rows) {
		expect(draft).toEqual(current(slug.replace('post-', 'Post ')));
		expect(revision).toBe(2);
	}
});

it('keeps content as it is if its migration fails, and goes on with the rest', async () => {
	const log = vi.spyOn(console, 'error').mockImplementation(() => {});
	const id = await addPage([own('a', old('Broken')), own('b', old('Fine'))]);

	await migrateSavedContent(db, config);

	expect((await getPage(id))?.draft.blocks).toEqual([
		own('a', old('Broken')),
		own('b', current('Fine'))
	]);
	expect(log).toHaveBeenCalledOnce();
	expect(log.mock.calls[0]?.[0]).toContain('block 1 of the page /');
	log.mockRestore();
});

it('notes the version of the settings of a shared block when a page is saved', async () => {
	const service = createPageService(db, config, { getFiles: () => Promise.resolve(new Map()) });
	const [shared] = await db
		.insert(sharedBlocks)
		.values({ name: 'Shared', draft: { type: 'cta', ...current('Draft') } })
		.returning({ id: sharedBlocks.id });
	const id = await addPage([]);
	const block = { id: 'a', shared: shared?.id ?? '', settings: { align: 'center' } };

	await service.saveBlocks(id, [block]);
	await service.publish(id);
	await migrateSavedContent(db, config);

	const expected = [{ ...block, version: 2 }];
	expect(await getPage(id)).toMatchObject({
		draft: { blocks: expected },
		published: { blocks: expected },
		revision: 2
	});
});

it('keeps the version of these settings while the block is not in the config', async () => {
	const without = defineConfig({ ...config, blocks: [block(plain, component)] });
	const service = createPageService(db, without, { getFiles: () => Promise.resolve(new Map()) });
	const [shared] = await db
		.insert(sharedBlocks)
		.values({ name: 'Shared', draft: { type: 'cta', ...current('Draft') } })
		.returning({ id: sharedBlocks.id });
	const reference = { id: 'a', shared: shared?.id ?? '', settings: { align: 'center' } };
	const id = await addPage([{ ...reference, version: 2 }]);

	await service.saveBlocks(id, [reference]);

	expect((await getPage(id))?.draft.blocks).toEqual([{ ...reference, version: 2 }]);
});

it('runs when the CMS opens', async () => {
	const id = await addPage([own('a', old('Hi'))]);
	await openServices({
		config,
		databaseUrl: connection.url,
		secret: 'a-secret-that-is-only-used-in-this-test',
		origin: 'http://localhost'
	});
	await closeConnection(connection.url);

	expect((await getPage(id))?.draft.blocks).toEqual([own('a', current('Hi'))]);
});
