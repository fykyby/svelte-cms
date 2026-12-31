import { expect, test } from '@playwright/test';
import { openGoogle } from './google.js';

let google: Awaited<ReturnType<typeof openGoogle>>;

test.beforeAll(async ({ baseURL }) => {
	google = await openGoogle(baseURL ?? '');
});
test.afterAll(() => google.close());

test('shows how people find the site in Google', async ({ page }) => {
	const errors: Error[] = [];
	page.on('pageerror', (error) => errors.push(error));

	await page.goto('/_/admin', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: 'Search performance' }).click();
	const main = page.getByRole('main');
	await expect(main).toContainText('1,234');
	await expect(main).toContainText('5.0%');
	await expect(page.getByRole('row').filter({ hasText: 'svelte cms' })).toContainText('25');

	await page.getByRole('radio', { name: '7 days' }).click();
	await expect(page).toHaveURL('/_/admin/search?period=7');

	await page.getByRole('button', { name: 'Submit to Google' }).click();
	await expect(main).toContainText("Google hasn't read it yet");

	await page.getByRole('link', { name: '/about', exact: true }).click();
	await expect(page).toHaveURL('/_/admin/search?period=7&page=%2Fabout');
	await expect(main).toContainText('How people find /about in Google');
	await page.getByRole('button', { name: 'Check in Google' }).click();
	await expect(main).toContainText('Google can show this page');
	expect(errors).toEqual([]);
});

test('shows the same in the editor of a page', async ({ page }) => {
	await page.goto('/_/admin', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: '/about', exact: true }).click();
	await page.getByRole('button', { name: 'In Google' }).click();
	const dialog = page.getByRole('dialog', { name: 'In Google' });
	await expect(dialog).toContainText('1,234');
	await expect(dialog).toContainText('svelte cms');
	await dialog.getByRole('button', { name: 'Check in Google' }).click();
	await expect(dialog).toContainText('Submitted and indexed');
});
