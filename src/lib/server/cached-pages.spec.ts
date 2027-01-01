import type { Cookies } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineConfig } from '../core/config.js';
import { defineCollection } from '../core/definitions.js';
import { select } from '../core/fields.js';
import { serveCached } from './cached-pages.js';
import { createPageMemory } from './page-memory.js';
import type { PageCacheService } from './services/page-cache.js';

const CACHEABLE = Symbol.for('@fykyby/svelte-cms/cacheable');

const posts = defineCollection({
	name: 'posts',
	label: 'Posts',
	fields: { category: select(['guides', 'news']) }
});
const config = defineConfig({ blocks: [], layouts: [], collections: [posts] });

let version: number | undefined;
let memory: ReturnType<typeof createPageMemory>;
beforeEach(() => {
	version = 1;
	memory = createPageMemory(1_000_000);
});

interface Visit {
	headers?: Record<string, string>;
	status?: number;
	cookies?: string[];
	method?: string;
	cacheable?: boolean;
	/** The address of the remote function, while `address` is that of the open page. */
	remote?: string;
	fails?: boolean;
}

let made = 0;

/** Opens an address, and says whether its page was made for this visit. */
async function visit(address: string, options: Visit = {}) {
	const { headers = {}, status = 200, cookies = [], method = 'GET', cacheable = true } = options;
	const url = new URL(address, 'https://example.test');
	const respond = vi.fn(() =>
		Promise.resolve(
			new Response(`Page ${++made}`, {
				status,
				headers: { 'content-type': 'text/html', etag: `"${made}"`, ...headers }
			})
		)
	);
	const cache = {
		memory,
		getState: () =>
			options.fails
				? Promise.reject(new Error('No database'))
				: Promise.resolve(version && { version, maxAge: 60_000 })
	} as unknown as PageCacheService;
	const response = await serveCached(
		{
			request: new Request(options.remote ? new URL(options.remote, url) : url, { method }),
			url,
			cookies: { getAll: () => cookies.map((name) => ({ name, value: 'x' })) } as Cookies,
			isRemoteRequest: !!options.remote,
			isDataRequest: false,
			locals: { [CACHEABLE]: cacheable }
		},
		config,
		() => Promise.resolve(cache),
		respond
	);
	return { response, text: await response.text(), isNew: respond.mock.calls.length > 0 };
}

/** Whether a second visit gets the page of the first one. */
async function isKept(address: string, options?: Visit) {
	await visit(address, options);
	return !(await visit(address, options)).isNew;
}

describe('serveCached', () => {
	it('sends the same page again, with its headers', async () => {
		const first = await visit('/about', { headers: { 'x-robots-tag': 'noindex' } });
		const second = await visit('/about');
		expect([first.isNew, second.isNew]).toEqual([true, false]);
		expect(second.text).toBe(first.text);
		expect([...second.response.headers]).toEqual([...first.response.headers]);
		expect(second.response.headers.get('cache-control')).toBe('private, no-cache');
		expect(second.response.headers.get('x-robots-tag')).toBe('noindex');
	});

	it('makes it anew once the content changed', async () => {
		await visit('/about');
		version = 2;
		expect((await visit('/about')).isNew).toBe(true);
	});

	it('keeps each page of a list, and what visitors filter by', async () => {
		expect(await isKept('/posts?page=2&category=news&sort=-date')).toBe(true);
		expect((await visit('/posts?page=3&category=news&sort=-date')).isNew).toBe(true);
		expect((await visit('https://other.test/posts?page=2')).isNew).toBe(true);
	});

	it('leaves out other addresses', async () => {
		expect(await isKept('/about?utm_source=news')).toBe(false);
		expect(await isKept('/posts?search=svelte')).toBe(false);
		expect(await isKept('/_/preview/about')).toBe(false);
	});

	it('never keeps or sends a page for someone who is logged in', async () => {
		for (const name of ['cms.session_token', '__Secure-cms.session_token', 'cms.two_factor']) {
			expect(await isKept('/about', { cookies: [name] })).toBe(false);
		}
		expect(memory.getInfo(1).entries).toBe(0);
		await visit('/about');
		expect((await visit('/about', { cookies: ['cms.session_token'] })).isNew).toBe(true);
		expect(await isKept('/about', { cookies: ['theme'] })).toBe(true);
	});

	it('only keeps whole pages of the CMS that are the same for everyone', async () => {
		expect(await isKept('/a', { cacheable: false })).toBe(false);
		expect(await isKept('/b', { status: 404 })).toBe(false);
		expect(await isKept('/c', { method: 'POST' })).toBe(false);
		expect(await isKept('/e', { headers: { 'set-cookie': 'a=b' } })).toBe(false);
		expect(await isKept('/f', { headers: { 'content-type': 'application/json' } })).toBe(false);
		const policy = "script-src 'nonce-abc'";
		expect(await isKept('/g', { headers: { 'content-security-policy': policy } })).toBe(false);

		const own = { headers: { 'cache-control': 'no-store' } };
		expect(await isKept('/h', own)).toBe(false);
		expect((await visit('/h', own)).response.headers.get('cache-control')).toBe('no-store');
	});

	it('keeps the data of pages for links, but of nothing else', async () => {
		const ask = (name: string, payload: string): Visit => ({
			remote: `/_app/remote/abc/${name}?payload=${payload}`,
			headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' }
		});
		expect(await isKept('/', ask('getPage', 'about'))).toBe(true);
		// From another page, it is the same.
		const again = await visit('/posts', ask('getPage', 'about'));
		expect(again.isNew).toBe(false);
		expect(again.response.headers.get('cache-control')).toBe('private, no-store');
		expect((await visit('/', ask('getPage', 'posts'))).isNew).toBe(true);
		expect((await visit('/')).isNew).toBe(true);

		const member = { ...ask('getPage', 'about'), cookies: ['cms.session_token'] };
		expect((await visit('/', member)).isNew).toBe(true);
		expect(await isKept('/', ask('getAccount', ''))).toBe(false);
		expect(await isKept('/', { ...ask('getPage', 'members'), cacheable: false })).toBe(false);
		version = 2;
		expect((await visit('/', ask('getPage', 'about'))).isNew).toBe(true);
	});

	it('makes every page anew while it is off or the database fails', async () => {
		await visit('/about');
		expect((await visit('/about', { fails: true })).isNew).toBe(true);
		version = undefined;
		expect((await visit('/about')).isNew).toBe(true);
	});
});
