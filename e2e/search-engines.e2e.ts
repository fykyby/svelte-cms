import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import sharp from 'sharp';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog');
const question = (page: Page) => page.getByRole('alertdialog');

/** A row of the SEO settings, by the end of its button's name. */
const settingRow = (page: Page, name: string) =>
	page
		.getByRole('main')
		.getByRole('listitem')
		.filter({ has: button(page, `Edit ${name}`) });

const NOINDEX = '<meta name="robots" content="noindex"';

async function open(request: APIRequestContext, path: string) {
	const response = await request.get(path);
	return { status: response.status(), headers: response.headers(), text: await response.text() };
}

// The second test hides the whole site.
test.describe.configure({ mode: 'serial' });

test('hides a page from search engines once it is published', async ({ page, request }) => {
	const row = page.locator('tbody tr').filter({ hasText: '/about' });
	const openList = () => page.goto('/_/admin/pages?search=/about', { waitUntil: 'networkidle' });

	const before = await open(request, '/about');
	expect(before.text).toMatch(/<link rel="canonical" href="http:\/\/localhost:4173\/about"/);
	expect(before.text).not.toContain(NOINDEX);
	expect(before.headers['x-robots-tag']).toBeUndefined();
	expect((await open(request, '/sitemap.xml')).text).toContain('localhost:4173/about<');

	await openList();
	await button(page, 'Actions for /about').click();
	await page.getByRole('menuitem', { name: 'Settings' }).click();
	const toggle = dialog(page).getByRole('switch', { name: 'Show in search engines' });
	await expect(toggle).toBeChecked();
	await toggle.click();
	await button(page, 'Save').click();
	await expect(dialog(page)).toBeHidden();
	await expect(row).toContainText('Hidden from search engines');
	expect((await open(request, '/about')).text).not.toContain(NOINDEX);

	await button(page, 'Actions for /about').click();
	await page.getByRole('menuitem', { name: 'Publish', exact: true }).click();
	await question(page).getByRole('button', { name: 'Publish page' }).click();
	await expect(question(page)).toBeHidden();
	expect((await open(request, '/about')).text).toContain(NOINDEX);
	expect((await open(request, '/sitemap.xml')).text).not.toContain('localhost:4173/about<');

	await page.goto('/_/admin/pages?index=no', { waitUntil: 'networkidle' });
	await expect(row).toBeVisible();
	await page.getByRole('checkbox', { name: 'Select /about', exact: true }).click();
	await button(page, 'Show in search').click();
	await expect(question(page)).toContainText('Show 1 page in search engines?');
	await question(page).getByRole('button', { name: 'Show 1 page' }).click();
	await expect(question(page)).toBeHidden();
	// It no longer matches the filter.
	await expect(row).toBeHidden();

	await openList();
	await button(page, 'Actions for /about').click();
	await page.getByRole('menuitem', { name: 'Publish', exact: true }).click();
	await question(page).getByRole('button', { name: 'Publish page' }).click();
	await expect(question(page)).toBeHidden();
	expect((await open(request, '/about')).text).not.toContain(NOINDEX);
});

test('hides the whole site from search engines', async ({ page, request }) => {
	const setting = settingRow(page, 'search engines');
	const badge = page.locator('header').getByText('Hidden from search');
	const toggle = dialog(page).getByRole('switch', { name: 'Show the site in search engines' });

	const robots = await open(request, '/robots.txt');
	expect(robots.headers['content-type']).toContain('text/plain');
	expect(robots.text).toContain('Sitemap: http://localhost:4173/sitemap.xml');
	expect((await open(request, '/_/admin/login')).headers['x-robots-tag']).toBe('noindex');

	await page.goto('/_/admin/seo/settings', { waitUntil: 'networkidle' });
	await expect(setting).toContainText('On');
	await button(page, 'Edit search engines').click();
	await toggle.click();
	await button(page, 'Save').click();
	await button(page, 'Hide site').click();
	await expect(dialog(page)).toBeHidden();
	await expect(setting).toContainText('Off');
	await expect(badge).toBeVisible();

	for (const path of ['/', '/about', '/posts']) {
		const { status, headers } = await open(request, path);
		expect(status).toBe(200);
		expect(headers['x-robots-tag']).toBe('noindex');
	}
	expect((await open(request, '/sitemap.xml')).status).toBe(404);
	// Search engines have to open the pages to see that they are hidden.
	expect((await open(request, '/robots.txt')).text).toBe('User-agent: *\nDisallow:\n');

	await button(page, 'Edit search engines').click();
	await expect(toggle).not.toBeChecked();
	await toggle.click();
	await button(page, 'Save').click();
	await expect(dialog(page)).toBeHidden();
	await expect(badge).toBeHidden();
	expect((await open(request, '/')).headers['x-robots-tag']).toBeUndefined();
	const sitemap = await open(request, '/sitemap.xml');
	expect(sitemap.headers['content-type']).toContain('xml');
	expect(sitemap.text).toContain('<loc>http://localhost:4173/</loc>');
	expect(sitemap.text).not.toContain('localhost:4173/404<');
});

test('describes the site for shared links and search engines', async ({ page, request }) => {
	const setting = (name: string) => settingRow(page, name);
	const readData = (html: string) =>
		JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)?.[1] ?? '{}') as {
			'@graph'?: { '@type': string }[];
		};

	// The code of the showcase describes its posts, and there is a page above them.
	const post = (await open(request, '/posts')).text.match(/href="(\/posts\/[^"?]+)"/)?.[1] ?? '';
	const types = readData((await open(request, post)).text)['@graph']?.map((part) => part['@type']);
	expect(types).toEqual(['BreadcrumbList', 'BlogPosting']);

	await page.goto('/_/admin/seo/settings', { waitUntil: 'networkidle' });
	await button(page, 'Edit identity').click();
	await dialog(page).getByLabel('Name').fill('Showcase </script><b>');
	await dialog(page).getByLabel('Profiles').fill('not an address');
	await button(page, 'Save').click();
	await expect(dialog(page).getByText('Enter full addresses')).toBeVisible();
	await dialog(page).getByLabel('Profiles').fill('https://social.test/showcase');
	await button(page, 'Save').click();
	await expect(dialog(page)).toBeHidden();
	await expect(setting('identity')).toContainText('Showcase');

	await button(page, 'Edit verification codes').click();
	await dialog(page)
		.getByLabel('Google Search Console')
		.fill('<meta name="google-site-verification" content="code123" />');
	await button(page, 'Save').click();
	await expect(dialog(page)).toBeHidden();
	await expect(setting('verification codes')).toContainText('For Google');

	await button(page, 'Edit AI training').click();
	await dialog(page).getByRole('switch', { name: 'Block AI training' }).click();
	await button(page, 'Save').click();
	await expect(dialog(page)).toBeHidden();
	await expect(setting('AI training')).toContainText('Blocked');
	expect((await open(request, '/robots.txt')).text).toMatch(
		/User-agent: GPTBot\n[^*]*Disallow: \//
	);

	await button(page, 'Edit sharing image').click();
	await button(page, 'Choose image').click();
	const picker = page.getByRole('dialog', { name: 'Choose an image' });
	const file = await sharp({ create: { width: 800, height: 800, channels: 3, background: 'red' } })
		.png()
		.toBuffer();
	await picker
		.getByLabel(/Drop images here/)
		.setInputFiles({ name: 'to-share.png', mimeType: 'image/png', buffer: file });
	await picker.getByRole('button', { name: 'to-share', exact: true }).click();
	await expect(picker).toBeHidden();
	await button(page, 'Save').click();
	await expect(setting('sharing image')).toContainText('to-share');

	const home = (await open(request, '/')).text;
	expect(home).toContain('<meta name="google-site-verification" content="code123"');
	expect(home).toContain('<meta property="og:title" content="Svelte CMS"');
	expect(home).toContain('<meta name="twitter:card" content="summary_large_image"');
	expect(readData(home)['@graph']).toEqual([
		expect.objectContaining({
			'@type': 'Organization',
			name: 'Showcase </script><b>',
			sameAs: ['https://social.test/showcase']
		}),
		expect.objectContaining({ '@type': 'WebSite' })
	]);
	expect((await open(request, '/about')).text).not.toContain('google-site-verification');
	expect((await open(request, '/nope')).text).not.toContain('og:title');

	const address = /<meta property="og:image" content="([^"]+)"/.exec(home)?.[1] ?? '';
	expect(address).toMatch(/^http:\/\/localhost:4173\/_\/media\/public\/[\da-f-]+\/share\.jpg$/);
	// The second time, it is only read from the storage.
	for (let time = 0; time < 2; time++) {
		const image = await request.get(address);
		expect(image.headers()['content-type']).toBe('image/jpeg');
		expect(await sharp(await image.body()).metadata()).toMatchObject({ width: 1200, height: 630 });
	}
	const missing = address.replace(/[\da-f]{12}\/share/, '000000000000/share');
	expect((await request.get(missing)).status()).toBe(404);

	// Moving to another page in the browser leaves only the tags of that page.
	await page.goto('/', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: 'About this page' }).click();
	await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', 'About');
	await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
	await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1);
});
