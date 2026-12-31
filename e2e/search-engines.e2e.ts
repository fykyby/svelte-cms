import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog');
const question = (page: Page) => page.getByRole('alertdialog');

const NOINDEX = '<meta name="robots" content="noindex"';

async function open(request: APIRequestContext, path: string) {
	const response = await request.get(path);
	return { status: response.status(), headers: response.headers(), text: await response.text() };
}

// The second test hides the whole site.
test.describe.configure({ mode: 'serial' });

test('hides a page from search engines once it is published', async ({ page, request }) => {
	const row = page.locator('tbody tr').filter({ hasText: '/about' });
	const openList = () => page.goto('/_/admin?search=/about', { waitUntil: 'networkidle' });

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

	await page.goto('/_/admin?index=no', { waitUntil: 'networkidle' });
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
	const setting = page
		.getByRole('main')
		.getByRole('listitem')
		.filter({ hasText: 'Search engines' });
	const badge = page.locator('header').getByText('Hidden from search');
	const toggle = dialog(page).getByRole('switch', { name: 'Show the site in search engines' });

	const robots = await open(request, '/robots.txt');
	expect(robots.headers['content-type']).toContain('text/plain');
	expect(robots.text).toContain('Sitemap: http://localhost:4173/sitemap.xml');
	expect((await open(request, '/_/admin/login')).headers['x-robots-tag']).toBe('noindex');

	await page.goto('/_/admin/settings', { waitUntil: 'networkidle' });
	await expect(setting).toContainText('On');
	await button(page, 'Change search engines').click();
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

	await button(page, 'Change search engines').click();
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
