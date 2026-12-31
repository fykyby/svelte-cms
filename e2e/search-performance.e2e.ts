import { expect, test } from '@playwright/test';
import { googleAccount, openGoogle } from './google.js';

let google: Awaited<ReturnType<typeof openGoogle>>;

test.beforeAll(async ({ baseURL }) => {
	google = await openGoogle(baseURL ?? '');
});
test.afterAll(() => google.close());

// The others need the connection that the first one makes.
test.describe.configure({ mode: 'serial' });

test('connects the Google account of an admin', async ({ page, request }) => {
	await page.goto('/_/admin', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: 'Search Performance' }).click();
	const main = page.getByRole('main');
	const dialog = page.getByRole('dialog', { name: 'Google Search Console' });
	await expect(main).toContainText("Google isn't connected");
	await main.getByRole('button', { name: 'Connect Google' }).click();
	await expect(dialog).toBeVisible();

	// Nobody can be sent back with a login that they didn't start.
	await page.goto('/_/google/callback?code=once&state=made-up');
	await expect(dialog.getByRole('alert')).toContainText('started in another browser');
	await dialog.getByRole('button', { name: 'Setup steps' }).click();
	await expect(dialog).toContainText('http://localhost:4173/_/google/callback');
	await dialog.getByRole('button', { name: 'Use a service account' }).click();
	await expect(dialog).toContainText('GOOGLE_SERVICE_ACCOUNT');
	await dialog.getByRole('button', { name: 'Use the Google login' }).click();
	await dialog.getByRole('button', { name: 'Back' }).click();

	await dialog.getByRole('button', { name: 'Connect with Google' }).click();
	await expect(page).toHaveURL('/_/admin/seo/performance?google=connected');
	await expect(dialog).toContainText(googleAccount);
	// It is clear which of the sites this is.
	const site = dialog.getByRole('combobox', { name: 'Site in Search Console' });
	await expect(site).toHaveText('http://localhost:4173/');
	await site.click();
	await expect(page.getByRole('option')).toHaveText([
		'http://localhost:4173/',
		'example.test (whole domain)'
	]);
	await page.getByRole('option', { name: 'example.test' }).click();
	await expect(page.getByText('Site saved')).toBeVisible();
	await expect(site).toHaveText('example.test (whole domain)');
	await site.click();
	await page.getByRole('option', { name: 'http://localhost:4173/' }).click();
	await expect(site).toHaveText('http://localhost:4173/');

	await page.keyboard.press('Escape');
	await expect(page).toHaveURL('/_/admin/seo/performance');
	await expect(main).toContainText('How people find the site in Google');

	// Only admins can connect one.
	const visitor = await request.get('/_/google/callback?code=once&state=x', {
		headers: { cookie: '' },
		maxRedirects: 0
	});
	expect(visitor.headers().location).toBe('/_/admin/seo/performance');
});

// Before the others, as the CMS remembers the numbers that it got.
test('opens at once while Google is slow', async ({ page }) => {
	const main = page.getByRole('main');
	const loading = main.getByText('Loading the numbers…');

	let release = google.holdNumbers();
	// The CMS remembers those of 28 days, as the account was connected on the same page.
	await page.goto('/_/admin/seo/performance?period=7');
	await expect(main).toContainText('How people find the site in Google');
	await expect(loading).toBeAttached();
	release();
	await expect(main).toContainText('1,234');
	await expect(loading).not.toBeAttached();

	release = google.holdNumbers();
	const period = page.getByRole('radio', { name: '3 months' });
	await period.click();
	await expect(period).toBeChecked();
	await expect(loading).toBeAttached();
	await expect(main).not.toContainText('1,234');
	release();
	await expect(main).toContainText('1,234');

	await page.route('**/getSearchPerformance*', (route) => route.abort());
	await page.getByRole('radio', { name: '1 year' }).click();
	await expect(main.getByRole('alert')).toContainText("The numbers couldn't be loaded");
});

test('shows how people find the site in Google', async ({ page }) => {
	const errors: Error[] = [];
	page.on('pageerror', (error) => errors.push(error));

	await page.goto('/_/admin', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: 'Search Performance' }).click();
	const main = page.getByRole('main');
	await expect(main).toContainText('1,234');
	await expect(main).toContainText('5.0%');
	await expect(page.getByRole('row').filter({ hasText: 'svelte cms' })).toContainText('25');

	await page.getByRole('radio', { name: '7 days' }).click();
	await expect(page).toHaveURL('/_/admin/seo/performance?period=7');

	await page.getByRole('button', { name: 'Submit to Google' }).click();
	await expect(main).toContainText("Google hasn't read it yet");

	await page.getByRole('link', { name: '/about', exact: true }).click();
	await expect(page).toHaveURL('/_/admin/seo/performance?period=7&page=%2Fabout');
	await expect(main).toContainText('How people find /about in Google');
	await page.getByRole('button', { name: 'Check in Google' }).click();
	await expect(main).toContainText('Google can show this page');
	expect(errors).toEqual([]);
});

test('shows the same in the editor of a page', async ({ page }) => {
	await page.goto('/_/admin', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: '/about', exact: true }).click();
	await page.getByRole('button', { name: 'SEO', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'SEO', exact: true });
	await expect(dialog).toContainText('1,234');
	await expect(dialog).toContainText('svelte cms');
	await dialog.getByRole('button', { name: 'Check in Google' }).click();
	await expect(dialog).toContainText('Submitted and indexed');
});

test('disconnects the account', async ({ page }) => {
	await page.goto('/_/admin/seo/performance', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Google connection' }).click();
	const dialog = page.getByRole('dialog', { name: 'Google Search Console' });
	await dialog.getByRole('button', { name: 'Disconnect' }).click();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Disconnect' }).click();
	await expect(dialog.getByRole('button', { name: 'Connect with Google' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('main')).toContainText("Google isn't connected");
	expect(google.countRevoked()).toBe(1);
});
