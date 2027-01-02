import { createVerify, generateKeyPairSync } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { groupDays } from '../../core/search-performance.js';
import { searchConsole } from '../google/search-console.js';
import { createSearchPerformanceService } from './search-performance.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
	modulusLength: 2048,
	privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
	publicKeyEncoding: { type: 'spki', format: 'pem' }
});
const key = JSON.stringify({ client_email: 'cms@project.test', private_key: privateKey });
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

interface Sent {
	url: string;
	init: RequestInit;
	body: Record<string, unknown>;
}

let sent: Sent[] = [];
/** What Google answers, apart from the token. */
let answer: (request: Sent) => Response;

const json = (value: unknown) => Response.json(value);
const row = (keys: string[], clicks: number) => ({
	keys,
	clicks,
	impressions: clicks * 10,
	ctr: 0.1,
	position: 4
});

beforeEach(() => {
	vi.useFakeTimers({ now: new Date('2026-06-10T12:00:00Z') });
	vi.spyOn(console, 'error').mockImplementation(() => {});
	sent = [];
	vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
		if (url === TOKEN_URL) {
			sent.push({ url, init, body: {} });
			return Promise.resolve(json({ access_token: 'secret-token' }));
		}
		const body = init.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : {};
		const request = { url, init, body };
		sent.push(request);
		return Promise.resolve(answer(request));
	});
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

const ORIGIN = 'https://site.test';
/** As if the site were verified. */
const create = (property = `${ORIGIN}/`) => {
	const { account, api } = searchConsole({ key });
	return createSearchPerformanceService(
		{ open: () => Promise.resolve({ account, api, property }) },
		ORIGIN
	);
};

describe('getContested', () => {
	it('finds phrases with several pages that are shown often enough', async () => {
		const page = (phrase: string, path: string, clicks: number) =>
			row([phrase, `https://site.test${path}`], clicks);
		answer = () =>
			json({
				rows: [
					page('cakes', '/a', 4),
					page('cakes', '/b?page=2', 3),
					page('cakes', '/b/#top', 3),
					page('cakes', '/rare', 1),
					// The same page twice, and one that is hardly ever shown.
					page('bread', '/a', 5),
					page('bread', '/a?x=1', 5),
					page('rolls', '/a', 50),
					page('rolls', '/b', 2),
					row(['rolls', 'https://old.test/c'], 50)
				]
			});
		expect(await create().getContested()).toEqual({
			data: [{ phrase: 'cakes', paths: ['/b', '/a'] }]
		});
		expect(sent.at(-1)?.body).toMatchObject({
			dimensions: ['query', 'page'],
			startDate: '2026-05-11',
			endDate: '2026-06-07'
		});
	});
});

describe('getPerformance', () => {
	beforeEach(() => {
		answer = ({ body }) => {
			const [dimension] = body.dimensions as string[];
			if (dimension === 'date') return json({ rows: [row(['2026-06-02'], 3)] });
			if (dimension === 'query') return json({ rows: [row(['svelte cms'], 2)] });
			if (dimension === 'page') {
				return json({
					rows: [row(['https://site.test/za%C5%BC'], 2), row(['https://old.test/a'], 1)]
				});
			}
			return json(body.endDate === '2026-06-07' ? { rows: [row([], 3)] } : {});
		};
	});

	it('asks for the last days that are final, and as many before them', async () => {
		const { data } = await create().getPerformance({ period: '7' });
		expect(data).toMatchObject({
			from: '2026-06-01',
			to: '2026-06-07',
			total: { clicks: 3, impressions: 30 },
			previous: { clicks: 0, position: 0 }
		});
		expect(data?.days).toHaveLength(7);
		expect(data?.days.map(({ clicks }) => clicks)).toEqual([0, 3, 0, 0, 0, 0, 0]);
		expect(data?.phrases).toMatchObject([{ label: 'svelte cms', clicks: 2 }]);
		// Those of another address of the site have no path here.
		expect(data?.pages).toMatchObject([
			{ label: '/zaż', path: '/za%C5%BC' },
			{ label: 'https://old.test/a' }
		]);
		expect(data?.pages[1]).not.toHaveProperty('path');
		expect(sent.map(({ body }) => body.startDate)).toContain('2026-05-25');
		expect(sent[1]?.url).toBe(
			'https://www.googleapis.com/webmasters/v3/sites/https%3A%2F%2Fsite.test%2F/searchAnalytics/query'
		);
	});

	it('leaves out other pages for one of them', async () => {
		const { data } = await create('sc-domain:site.test').getPerformance({
			period: '7',
			path: '/zaż'
		});
		expect(data?.pages).toEqual([]);
		const queries = sent.filter(({ url }) => url !== TOKEN_URL);
		expect(queries).toHaveLength(4);
		for (const { url, body } of queries) {
			expect(url).toContain('/sites/sc-domain%3Asite.test/');
			expect(JSON.stringify(body)).toContain('https://site.test/za%C5%BC');
		}
	});

	it('remembers the answers for 6 hours', async () => {
		const countQueries = () => sent.filter(({ url }) => url !== TOKEN_URL).length;
		const service = create();
		await service.getPerformance({ period: '7' });
		const count = countQueries();
		vi.advanceTimersByTime(5 * 60 * 60 * 1000);
		await service.getPerformance({ period: '7' });
		expect(countQueries()).toBe(count);
		vi.advanceTimersByTime(2 * 60 * 60 * 1000);
		await service.getPerformance({ period: '7' });
		expect(countQueries()).toBe(count * 2);
	});

	it('uses the same token for other questions', async () => {
		const service = create();
		await service.getPerformance({ period: '7' });
		await service.getPerformance({ period: '28' });
		expect(sent.filter(({ url }) => url === TOKEN_URL)).toHaveLength(1);
	});

	it('signs the request for a token', async () => {
		await create().getPerformance({ period: '7' });
		const body = sent[0]?.init.body as URLSearchParams;
		const [head, claims, signature = ''] = (body.get('assertion') ?? '').split('.');
		const isRight = createVerify('RSA-SHA256')
			.update(`${head}.${claims}`)
			.verify(publicKey, signature, 'base64url');
		expect(isRight).toBe(true);
		expect(JSON.parse(Buffer.from(claims ?? '', 'base64url').toString())).toMatchObject({
			iss: 'cms@project.test',
			aud: TOKEN_URL,
			scope: 'https://www.googleapis.com/auth/webmasters.readonly'
		});
	});

	it('says what is wrong, and asks again the next time', async () => {
		const works = answer;
		answer = () => new Response('no', { status: 403 });
		const service = create();
		const { problem } = await service.getPerformance({ period: '7' });
		expect(problem).toContain('cms@project.test has no access to https://site.test/');
		answer = works;
		expect((await service.getPerformance({ period: '7' })).data).toBeDefined();
	});

	it('does nothing until the site is verified', async () => {
		const service = createSearchPerformanceService(
			{ open: () => Promise.resolve(undefined) },
			ORIGIN
		);
		expect(await service.isConnected()).toBe(false);
		expect((await service.getPerformance({ period: '7' })).problem).toBeDefined();
		expect(sent).toEqual([]);
	});
});

it('adds up days for a long period', () => {
	const days = ['01', '02', '03'].map((day) => ({
		date: `2026-06-${day}`,
		clicks: 1,
		impressions: 5
	}));
	expect(groupDays(days, 2)).toEqual([
		{ date: '2026-06-01', clicks: 2, impressions: 10 },
		{ date: '2026-06-03', clicks: 1, impressions: 5 }
	]);
});

it('says whether Google shows a page', async () => {
	answer = () =>
		json({
			inspectionResult: {
				inspectionResultLink: 'https://search.google.com/x',
				indexStatusResult: {
					verdict: 'NEUTRAL',
					coverageState: 'Duplicate',
					lastCrawlTime: '2026-06-01T10:00:00Z',
					googleCanonical: 'https://site.test/other'
				}
			}
		});
	expect((await create().inspect('/about')).data).toEqual({
		isIndexed: false,
		text: 'Duplicate',
		crawledAt: new Date('2026-06-01T10:00:00Z'),
		canonical: 'https://site.test/other',
		link: 'https://search.google.com/x'
	});
	expect(sent.at(-1)?.body).toEqual({
		inspectionUrl: 'https://site.test/about',
		siteUrl: 'https://site.test/',
		languageCode: 'en'
	});
});

it('reads and submits the sitemap', async () => {
	answer = () => new Response('', { status: 404 });
	expect((await create().getSitemap()).data).toBeNull();
	answer = () => json({ lastDownloaded: '2026-06-01T10:00:00Z', errors: '2', warnings: '0' });
	expect((await create().getSitemap()).data).toMatchObject({ errors: 2, warnings: 0 });
	answer = () => new Response(null, { status: 204 });
	expect((await create().submitSitemap()).data).toBe(true);
	expect(sent.at(-1)?.init.method).toBe('PUT');
	expect(sent.at(-1)?.url).toMatch(/\/sitemaps\/https%3A%2F%2Fsite\.test%2Fsitemap\.xml$/);
});

it('remembers the sitemap for 15 minutes, or until it is submitted', async () => {
	let errors = 1;
	answer = ({ init }) =>
		init.method === 'PUT' ? new Response(null, { status: 204 }) : json({ errors, warnings: 0 });
	const service = create();
	const countErrors = async () => (await service.getSitemap()).data?.errors;
	expect(await countErrors()).toBe(1);
	errors = 2;
	expect(await countErrors()).toBe(1);
	await service.submitSitemap();
	expect(await countErrors()).toBe(2);
	errors = 3;
	expect(await countErrors()).toBe(2);
	vi.advanceTimersByTime(16 * 60 * 1000);
	expect(await countErrors()).toBe(3);
});

it('never shows parts of a key that is wrong', () => {
	expect(() => searchConsole({ key: '{"private_key": "hidden"' })).toThrow(
		/^(?!.*hidden).*JSON key/
	);
	expect(() => searchConsole({ key: '' })).toThrow('empty');
});
