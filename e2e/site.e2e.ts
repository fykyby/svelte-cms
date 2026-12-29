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

	await page.goto('/');
	await page.evaluate(() => document.body.setAttribute('data-same-document', ''));
	await page.getByRole('link', { name: 'About this page' }).click();

	await expect(page).toHaveURL('/about');
	await expect(page).toHaveTitle('About - Svelte CMS');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('About the showcase');
	await expect(page.locator('body')).toHaveAttribute('data-same-document');
	expect(errors).toEqual([]);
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
