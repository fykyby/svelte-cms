import { expect, test } from '@playwright/test';
import { googleAccount, googleCode, openGoogle } from './google.js';

let google: Awaited<ReturnType<typeof openGoogle>>;

test.beforeAll(async ({ baseURL }) => {
	google = await openGoogle(baseURL ?? '');
});
test.afterAll(() => google.close());

// The others need the connection that the first one makes.
test.describe.configure({ mode: 'serial' });

test('verifies the site for the service account', async ({ page, request }) => {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: 'Search Performance' }).click();
	const main = page.getByRole('main');
	const dialog = page.getByRole('dialog', { name: 'Google Search Console' });
	await expect(main).toContainText("Google isn't connected");
	await main.getByRole('button', { name: 'Connect Google' }).click();
	await expect(dialog).toContainText(googleAccount);
	await expect(dialog).toContainText('http://localhost:4173/');
	await expect(dialog).toContainText('Not verified yet');
	expect(await (await request.get('/')).text()).not.toContain(googleCode);

	await dialog.getByRole('button', { name: 'Setup steps' }).click();
	await expect(dialog).toContainText('Site Verification API');
	await dialog.getByRole('button', { name: 'Back' }).click();

	// The stand-in opens the home page and looks for the tag, like Google.
	await dialog.getByRole('button', { name: 'Verify this site' }).click();
	await expect(page.getByText('Site verified')).toBeVisible();
	await expect(dialog.getByRole('button', { name: 'Verify again' })).toBeVisible();
	expect(await (await request.get('/')).text()).toContain(
		`<meta name="google-site-verification" content="${googleCode}"`
	);

	await page.keyboard.press('Escape');
	await expect(main).toContainText('How people find the site in Google');

	await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
	await expect(main).toContainText('Visits from Google');
	await expect(main).toContainText('1,234');
});

// Before the others, as the CMS remembers the numbers that it got.
test('opens at once while Google is slow', async ({ page }) => {
	const main = page.getByRole('main');
	const loading = main.getByText('Loading the numbers…');

	let release = google.holdNumbers();
	// The CMS remembers those of 28 days, as the site was verified on the same page.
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

	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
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
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: '/about', exact: true }).click();
	await page.getByRole('button', { name: 'SEO', exact: true }).click();
	const panel = page.getByRole('region', { name: 'SEO', exact: true });
	await expect(panel).toContainText('1,234');
	await expect(panel).toContainText('svelte cms');
	await panel.getByRole('button', { name: 'Check in Google' }).click();
	await expect(panel).toContainText('Submitted and indexed');
});
