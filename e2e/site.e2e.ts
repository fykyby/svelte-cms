import { expect, test } from '@playwright/test';

test('renders a page in its layout, on the server', async ({ request }) => {
	const response = await request.get('/');
	const html = await response.text();

	expect(response.status()).toBe(200);
	expect(html).toContain('<title>Svelte CMS</title>');
	expect(html).toContain('Pages built from blocks');
	expect(html).toContain('Define your own blocks');
	expect(html).toContain('Svelte CMS showcase');
});

test('moves between pages without a reload', async ({ page }) => {
	const errors: Error[] = [];
	page.on('pageerror', (error) => errors.push(error));

	// A click before the page's script has started is an ordinary link.
	await page.goto('/', { waitUntil: 'networkidle' });
	await page.evaluate(() => document.body.setAttribute('data-same-document', ''));
	await page.getByRole('link', { name: 'About this page' }).click();

	await expect(page).toHaveURL('/about');
	await expect(page).toHaveTitle('About - Svelte CMS');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('About the showcase');
	await expect(page.locator('body')).toHaveAttribute('data-same-document');
	expect(errors).toEqual([]);
});

test('shows the way to a page', async ({ page }) => {
	await page.goto('/about');
	const trail = page.getByRole('navigation', { name: /breadcrumb/i });
	await expect(trail.getByRole('listitem').filter({ hasText: /./ })).toHaveText(['Home', 'About']);
	await trail.getByRole('link').click();
	await expect(page).toHaveURL('/');
	await expect(trail).toBeHidden();
});

test('keeps the footer at the bottom of a short page', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 3000 });
	await page.goto('/about');
	const footer = await page.getByRole('contentinfo').boundingBox();
	expect((footer?.y ?? 0) + (footer?.height ?? 0)).toBeCloseTo(3000, 0);
});

for (const [name, path] of [
	['a page that does not exist', '/nope'],
	['a draft', '/draft'],
	['a language prefix', '/pl']
] as const) {
	test(`returns a 404 for ${name}`, async ({ request }) => {
		const response = await request.get(path);

		expect(response.status()).toBe(404);
		expect(await response.text()).not.toContain('Not published yet');
	});
}

test('shows the page for addresses that lead nowhere', async ({ page, request }) => {
	// Its own address leads nowhere too, and so does a page of a list past its end.
	for (const path of ['/nope', '/404', '/posts/nope', '/posts?page=999']) {
		const response = await request.get(path);
		const html = await response.text();
		expect(response.status()).toBe(404);
		expect(response.headers().etag).toBeUndefined();
		expect(html).toContain('<title>Page not found - Svelte CMS</title>');
		expect(html).toContain('Nothing lives here');
		expect(html).toContain('Svelte CMS showcase');
	}

	const errors: Error[] = [];
	page.on('pageerror', (error) => errors.push(error));
	await page.goto('/', { waitUntil: 'networkidle' });
	await page.evaluate(() => {
		document.body.setAttribute('data-same-document', '');
		const link = document.createElement('a');
		link.href = '/nope';
		link.textContent = 'Broken link';
		document.querySelector('main')?.prepend(link);
	});
	await page.getByRole('link', { name: 'Broken link' }).click();
	await expect(page).toHaveURL('/nope');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nothing lives here');
	await expect(page.locator('body')).toHaveAttribute('data-same-document');
	await page.getByRole('link', { name: 'Back home' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pages built from blocks');
	expect(errors).toEqual([]);
});
