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

	it('have no effect if the app turned it off', async () => {
		const off = createPageCacheService(db, false);
		expect(off.isAvailable).toBe(false);
		expect(await off.getState()).toBeUndefined();
		let made = 0;
		const load = () =>
			off.rememberPage(
				new Request('https://example.test'),
				'a',
				() => Promise.resolve(++made),
				() => true
			);
		expect([await load(), await load()]).toEqual([1, 2]);
		// Left out, it only keeps the content of pages.
		expect(createPageCacheService(db).isAvailable).toBe(true);
		expect(await createPageCacheService(db).getState()).toBeDefined();
	});

	it('refuses a wrong limit', () => {
		expect(() => createPageCacheService(db, { maxMemory: 'much' })).toThrow('maxMemory');
	});
});

describe('the content of pages', () => {
	const request = (method = 'GET') => new Request('https://example.test', { method });
	let made = 0;
	const make = () => Promise.resolve({ blocks: [{ made: ++made, empty: undefined }] });
	const get = (key: string, sent = request(), canKeep = true) =>
		cache.rememberPage(sent, key, make, () => canKeep);

	it('is loaded once, until something that is live changes', async () => {
		const first = await get('a');
		expect(await get('a')).toStrictEqual(first);
		expect(await get('b')).not.toEqual(first);
		await cache.clear();
		expect(await get('a')).not.toEqual(first);
	});

	it('is a copy for each visitor', async () => {
		const first = await get('copy');
		const original = structuredClone(first);
		first.blocks.reverse().pop();
		const second = await get('copy');
		expect(second).toStrictEqual(original);
		second.blocks.pop();
		expect(await get('copy')).toStrictEqual(original);
	});

	it('is not kept if it must not be, or while the cache is off', async () => {
		expect(await get('no', request(), false)).not.toEqual(await get('no', request(), false));
		await get('off');
		await cache.save({ enabled: false, seconds: 60 });
		expect(await get('off')).not.toEqual(await get('off'));
		await cache.save({ enabled: true, seconds: 60 });
	});

	it('is new in a request that changed it, and the same in one that only reads', async () => {
		const [reading, writing] = [request(), request('POST')];
		const [read, written] = [await get('r', reading), await get('w', writing)];
		await cache.clear();
		expect(await get('w', writing)).not.toEqual(written);
		// What it knows is from before the change, so it can't find or keep anything newer.
		await get('r', reading);
		expect(await get('r')).not.toEqual(read);
	});

	it('still loads if the database fails here', async () => {
		const broken = createPageCacheService({
			select: () => ({
				from: () => ({
					leftJoin: () => ({
						prepare: () => ({ execute: () => Promise.reject(new Error('No database')) })
					})
				})
			})
		} as unknown as Database);
		expect(await broken.rememberSite(request(), 'icons', () => Promise.resolve(1))).toBe(1);
	});

	it('does not count what the whole site has once', async () => {
		await cache.clear();
		const load = () => cache.rememberSite(request(), 'icons', make);
		expect(await load()).toStrictEqual(await load());
		expect(await cache.getInfo()).toMatchObject({ entries: 0 });
	});
});
