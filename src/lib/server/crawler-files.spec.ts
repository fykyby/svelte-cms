import { describe, expect, it } from 'vitest';
import { isCrawlerFileRequest, serveCrawlerFile, writeSitemap } from './crawler-files.js';

const request = (path: string, routeId: string | null = '/[...path]', method = 'GET') => {
	const url = new URL(path, 'https://site.test');
	return { url, route: { id: routeId }, request: new Request(url, { method }) } as Parameters<
		typeof isCrawlerFileRequest
	>[0];
};

describe('isCrawlerFileRequest', () => {
	it.each(['/robots.txt', '/sitemap.xml', '/sitemap.xml?a=b'])('is for %s', (path) => {
		expect(isCrawlerFileRequest(request(path))).toBe(true);
	});

	it.each(['/', '/about/robots.txt', '/sitemap'])('is not for %s', (path) => {
		expect(isCrawlerFileRequest(request(path))).toBe(false);
	});

	it('leaves it to a route of the app, if there is one', () => {
		expect(isCrawlerFileRequest(request('/sitemap.xml', '/sitemap.xml'))).toBe(false);
		expect(isCrawlerFileRequest(request('/sitemap.xml', '/(files)/sitemap.xml'))).toBe(false);
	});

	it('only reads', () => {
		expect(isCrawlerFileRequest(request('/sitemap.xml', null, 'POST'))).toBe(false);
	});
});

const serve = async (
	path: string,
	{ indexed = true, maintenance = false, blockAiTraining = false } = {}
) => {
	const services = {
		searchEngines: {
			toUrl: (path: string) => `https://site.test${path}`,
			getSitemap: () => Promise.resolve([{ url: 'https://site.test/about', changedAt: null }])
		},
		siteSettings: {
			get: () =>
				Promise.resolve({
					indexed,
					blockAiTraining,
					maintenance: { enabled: maintenance, title: 'Later', text: '' }
				})
		}
	} as unknown as Parameters<typeof serveCrawlerFile>[1];
	const response = await serveCrawlerFile(new URL(path, 'https://site.test'), services, {
		'retry-after': '60'
	});
	return { response, text: await response.text() };
};

describe('serveCrawlerFile', () => {
	it('blocks nothing in robots.txt, and links to the sitemap', async () => {
		const { response, text } = await serve('/robots.txt');

		expect(response.headers.get('content-type')).toContain('text/plain');
		expect(text).toBe('User-agent: *\nDisallow:\n\nSitemap: https://site.test/sitemap.xml\n');
	});

	it('lets search engines see that a hidden site asks not to be listed', async () => {
		expect((await serve('/robots.txt', { indexed: false })).text).toBe(
			'User-agent: *\nDisallow:\n'
		);
		expect((await serve('/sitemap.xml', { indexed: false })).response.status).toBe(404);
	});

	it('blocks AI training, but not the search of the same companies', async () => {
		const { text } = await serve('/robots.txt', { blockAiTraining: true });
		const [everyone, training, sitemap] = text.split('\n\n');

		expect(everyone).toBe('User-agent: *\nDisallow:');
		expect(training).toMatch(/^(User-agent: [\w-]+\n)+Disallow: \/$/);
		expect(training).toContain('User-agent: GPTBot\n');
		expect(text).not.toContain('SearchBot');
		expect(sitemap).toContain('Sitemap: ');
	});

	it('keeps robots.txt during maintenance, but not the sitemap', async () => {
		expect((await serve('/robots.txt', { maintenance: true })).response.status).toBe(200);
		const { response, text } = await serve('/sitemap.xml', { maintenance: true });
		expect(response.status).toBe(503);
		expect(response.headers.get('retry-after')).toBe('60');
		expect(text).not.toContain('about');
	});
});

describe('writeSitemap', () => {
	it('lists addresses, with when they changed if that is known', () => {
		const xml = writeSitemap([
			{ url: 'https://site.test/', changedAt: new Date('2026-05-31T09:30:00Z') },
			{ url: 'https://site.test/a?b&c', changedAt: null }
		]);

		expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns=/);
		expect(xml).toContain(
			'<url><loc>https://site.test/</loc><lastmod>2026-05-31T09:30:00.000Z</lastmod></url>'
		);
		expect(xml).toContain('<url><loc>https://site.test/a?b&amp;c</loc></url>');
	});
});
