import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import type { Database } from '../db/index.js';
import {
	items,
	layouts,
	media,
	pages,
	redirects,
	sharedBlocks,
	siteSettings
} from '../db/schema.js';
import { createPageCacheService } from './page-cache.js';

let connection: Awaited<ReturnType<typeof connectUnitDatabase>>;
let db: Database;
let cache: ReturnType<typeof createPageCacheService>;
beforeAll(async () => {
	connection = await connectUnitDatabase('page_cache');
	db = connection.db;
	cache = createPageCacheService(db, { maxMemory: '1M' });
});
afterAll(() => connection?.close());

const getVersion = async () => (await cache.getState())?.version ?? 0;

/** How often something raised the version. */
async function countRaises(change: () => Promise<unknown>) {
	const before = await getVersion();
	await change();
	return (await getVersion()) - before;
}

const page = { title: 'Page', layout: 'main', blocks: [] };
const content = { version: 1, data: {} };

describe('the version of what is live', () => {
	it('follows pages, but not their drafts', async () => {
		const at = eq(pages.path, '/a');
		expect(await countRaises(() => db.insert(pages).values({ path: '/a', draft: page }))).toBe(0);
		expect(await countRaises(() => db.update(pages).set({ path: '/a', draft: page }))).toBe(0);
		expect(await countRaises(() => db.update(pages).set({ published: page }).where(at))).toBe(1);
		const title = { ...page, title: 'New' };
		expect(await countRaises(() => db.update(pages).set({ draft: title }).where(at))).toBe(0);
		expect(await countRaises(() => db.update(pages).set({ published: title }).where(at))).toBe(1);
		expect(await countRaises(() => db.update(pages).set({ path: '/b' }).where(at))).toBe(1);
		expect(await countRaises(() => db.update(pages).set({ published: null }))).toBe(1);
		expect(await countRaises(() => db.delete(pages))).toBe(0);
	});

	it('follows items, but not private ones, which are never published', async () => {
		const item = { collection: 'posts', slug: 'a', draft: content };
		expect(await countRaises(() => db.insert(items).values(item))).toBe(0);
		const live = { ...item, slug: 'b', published: content };
		expect(await countRaises(() => db.insert(items).values(live))).toBe(1);
		expect(
			await countRaises(() => db.update(items).set({ slug: 'c' }).where(eq(items.slug, 'b')))
		).toBe(1);
		expect(await countRaises(() => db.delete(items))).toBe(1);
	});

	it('follows layouts, shared blocks, files and settings', async () => {
		const layout = { name: 'main', draft: content, published: content };
		expect(await countRaises(() => db.insert(layouts).values(layout))).toBe(1);
		const shared = { ...content, type: 'cta' };
		const block = { name: 'CTA', draft: shared, published: shared };
		expect(await countRaises(() => db.insert(sharedBlocks).values(block))).toBe(1);
		const file = { folder: crypto.randomUUID(), name: 'a.webp', size: 1 };
		// Nothing can show it yet.
		expect(await countRaises(() => db.insert(media).values(file))).toBe(0);
		expect(await countRaises(() => db.update(media).set({ alt: 'New' }))).toBe(1);
		expect(await countRaises(() => db.delete(media))).toBe(1);
		expect(await countRaises(() => db.insert(siteSettings).values({ indexed: false }))).toBe(1);
		// Only used for addresses without a page.
		expect(await countRaises(() => db.insert(redirects).values({ from: '/x', to: '/y' }))).toBe(0);
	});

	it('changes once for everything that is saved together, and only then', async () => {
		const values = ['x', 'y', 'z'].map((slug) => ({
			collection: 'posts',
			slug,
			draft: content,
			published: content
		}));
		const raises = await countRaises(() =>
			db.transaction(async (tx) => {
				const before = await getVersion();
				await tx.insert(items).values(values);
				await tx.update(items).set({ slug: 'x2' }).where(eq(items.slug, 'x'));
				// What isn't committed can't be seen yet, so a page made now still has the old content.
				expect(await getVersion()).toBe(before);
			})
		);
		expect(raises).toBe(1);
		const failed = db.transaction(async (tx) => {
			await tx.delete(items);
			throw new Error('Stop');
		});
		expect(await countRaises(() => failed.catch(() => {}))).toBe(0);
	});

	it('lets changes at the same time go on', async () => {
		const [first, second] = ['m', 'n'].map((slug) => ({
			collection: 'posts',
			slug,
			draft: content,
			published: content
		}));
		if (!first || !second) throw new Error('Missing');
		expect(
			await countRaises(() =>
				db.transaction(async (tx) => {
					await tx.insert(items).values(first);
					// Would wait forever if the first one held the version.
					await db.insert(items).values(second);
				})
			)
		).toBe(2);
	});
});

describe('the settings', () => {
	it('turn it off, and say how long a page can be kept', async () => {
		await cache.save({ enabled: true, seconds: 300 });
		expect((await cache.getState())?.maxAge).toBe(300_000);
		cache.memory.keep('/', await getVersion(), { body: new Uint8Array(10), headers: [] });
		expect(await cache.getInfo()).toMatchObject({ entries: 1, maxBytes: 1024 ** 2 });

		await cache.save({ enabled: false, seconds: 300 });
		expect(await cache.getState()).toBeUndefined();
		expect(await cache.getInfo()).toMatchObject({ entries: 0, bytes: 0 });
		await cache.save({ enabled: true, seconds: 60 });
	});

	it('can be cleared, for every server', async () => {
		const other = createPageCacheService(db, true);
		other.memory.keep('/', await getVersion(), { body: new Uint8Array(10), headers: [] });
		await cache.clear();
		expect(await other.getInfo()).toMatchObject({ entries: 0 });
	});

	it('has no effect unless the app allows it, and refuses a wrong limit', async () => {
		expect(await createPageCacheService(db).getState()).toBeUndefined();
		expect(() => createPageCacheService(db, { maxMemory: 'much' })).toThrow('maxMemory');
	});
});
