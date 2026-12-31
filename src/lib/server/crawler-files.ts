import type { RequestEvent } from '@sveltejs/kit';
import { ROBOTS_PATH, SITEMAP_PATH } from '../core/paths.js';
import type { Services } from './cms.js';
import type { SitemapEntry } from './services/search-engines.js';

/** Whether a request is for one of the files that search engines look for, and the app has none of its own. */
export function isCrawlerFileRequest({
	request: { method },
	route,
	url: { pathname }
}: Pick<RequestEvent, 'request' | 'route' | 'url'>): boolean {
	return (
		(method === 'GET' || method === 'HEAD') &&
		(pathname === ROBOTS_PATH || pathname === SITEMAP_PATH) &&
		!route.id?.endsWith(pathname)
	);
}

/** Answers with `robots.txt` or the sitemap. `maintenance` is what to add to a 503. */
export async function serveCrawlerFile(
	{ pathname }: URL,
	{ searchEngines, siteSettings }: Pick<Services, 'searchEngines' | 'siteSettings'>,
	maintenance: Record<string, string>
): Promise<Response> {
	const { indexed, blockAiTraining, maintenance: message } = await siteSettings.get();
	if (pathname === ROBOTS_PATH) {
		// Also during maintenance: without it, search engines would think that nothing is allowed.
		const text = writeRobots({
			sitemap: indexed ? searchEngines.toUrl(SITEMAP_PATH) : undefined,
			blockAiTraining
		});
		return new Response(text, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
	}

	if (message.enabled) {
		return new Response('Down for maintenance', { status: 503, headers: maintenance });
	}
	if (!indexed) return new Response('Not found', { status: 404 });
	return new Response(writeSitemap(await searchEngines.getSitemap()), {
		headers: { 'content-type': 'application/xml; charset=utf-8' }
	});
}

/**
 * What crawlers call themselves that collect texts to train AI models. Those that find pages for the
 * searches and answers of the same companies have other names, such as `OAI-SearchBot`.
 */
const AI_TRAINING_CRAWLERS = [
	'GPTBot',
	'ClaudeBot',
	'Google-Extended',
	'Applebot-Extended',
	'meta-externalagent',
	'Amazonbot',
	'CCBot'
];

/**
 * Search engines aren't kept from anything, not even from a site that is hidden or the admin panel:
 * they have to open a page to see that they must not list it.
 */
export function writeRobots({
	sitemap,
	blockAiTraining
}: {
	sitemap?: string;
	blockAiTraining: boolean;
}): string {
	const blocked = AI_TRAINING_CRAWLERS.map((name) => `User-agent: ${name}\n`).join('');
	return [
		'User-agent: *\nDisallow:\n',
		...(blockAiTraining ? [`${blocked}Disallow: /\n`] : []),
		...(sitemap ? [`Sitemap: ${sitemap}\n`] : [])
	].join('\n');
}

export function writeSitemap(entries: SitemapEntry[]): string {
	const urls = entries.map(({ url, changedAt }) => {
		const changed = changedAt ? `<lastmod>${changedAt.toISOString()}</lastmod>` : '';
		return `<url><loc>${escapeXml(url)}</loc>${changed}</url>\n`;
	});
	return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('')}</urlset>
`;
}

const escapeXml = (text: string) =>
	text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
