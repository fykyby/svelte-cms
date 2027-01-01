import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { testDatabaseUrl } from './database.js';

const sql = postgres(testDatabaseUrl, { max: 1, onnotice: () => {} });
test.afterAll(() => sql.end());

const heading = (page: Page) => page.getByRole('heading', { level: 1 });

/** Chooses a page for errors in the site settings, or none. */
async function chooseErrorPage(page: Page, path: string | undefined) {
	await page.goto('/_/admin/settings', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Change error page', exact: true }).click();
	const dialog = page.getByRole('dialog');
	if (path) {
		await dialog.getByRole('searchbox').fill(path);
		await dialog.getByRole('listitem').filter({ hasText: path }).getByRole('button').click();
	} else {
		await dialog.getByRole('button', { name: 'Use none' }).click();
	}
	await expect(dialog).toBeHidden();
	await expect(
		page.getByRole('main').getByRole('listitem').filter({ hasText: 'Error Page' })
	).toContainText(path ?? 'None');
}

// These break the site for everyone, so nothing else can run at the same time.
test.describe.serial('errors', () => {
	test('shows the chosen page when something fails', async ({ page }) => {
		// Redirects are looked up for paths without a page.
		await sql`alter table cms.redirects rename to redirects_gone`;
		try {
			const response = await page.goto('/nope', { waitUntil: 'networkidle' });
			expect(response?.status()).toBe(500);
			await expect(heading(page)).toHaveText('That was our fault');
			await expect(page.getByRole('banner')).toBeVisible();
			await expect(page).toHaveTitle(/^Something went wrong/);
			await page.getByRole('link', { name: 'Back home' }).click();
			// Nothing of the error stays on the screen, with the Back button either.
			await expect(heading(page)).toHaveText('Pages built from blocks');
			await page.goBack();
			await expect(heading(page)).toHaveText('That was our fault');
		} finally {
			await sql`alter table cms.redirects_gone rename to redirects`;
		}
		// Its own address leads nowhere.
		expect((await page.goto('/error'))?.status()).toBe(404);
	});

	test('shows it without the layout while the database fails', async ({ browser, page }) => {
		const visitor = await (await browser.newContext({ storageState: undefined })).newPage();
		await visitor.goto('/');
		await sql`alter schema cms rename to cms_gone`;
		try {
			expect((await visitor.goto('/', { waitUntil: 'networkidle' }))?.status()).toBe(500);
			await expect(heading(visitor)).toHaveText('That was our fault');
			await expect(visitor.getByRole('banner')).toBeHidden();

			// The admin panel can't even check who is logged in.
			expect((await page.goto('/_/admin'))?.status()).toBe(500);
			await expect(heading(page)).toHaveText('Something went wrong');
		} finally {
			await sql`alter schema cms_gone rename to cms`;
		}
	});

	test('has a built-in page for when none is chosen or nothing loads', async ({ page }) => {
		await chooseErrorPage(page, undefined);
		await sql`alter table cms.redirects rename to redirects_gone`;
		try {
			expect((await page.goto('/nope', { waitUntil: 'networkidle' }))?.status()).toBe(500);
			await expect(heading(page)).toHaveText('Something went wrong');
			await page.getByRole('link', { name: 'Go to the home page' }).click();
			await expect(heading(page)).toHaveText('Pages built from blocks');
		} finally {
			await sql`alter table cms.redirects_gone rename to redirects`;
		}
		await chooseErrorPage(page, '/error');

		// Without a connection, the browser can't ask for the chosen one.
		await page.goto('/', { waitUntil: 'networkidle' });
		await page.route(/\/remote\//, (route) => route.abort());
		await page.getByRole('banner').getByRole('link', { name: 'Posts' }).click();
		await expect(heading(page)).toHaveText('Something went wrong');
	});

	test('keeps the sidebar in the admin panel', async ({ page, browser }) => {
		expect((await page.goto('/_/admin/nope', { waitUntil: 'networkidle' }))?.status()).toBe(404);
		await expect(heading(page)).toHaveText('Error');
		await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
		await page.getByRole('link', { name: 'Redirects' }).click();
		await expect(heading(page)).toHaveText('Redirects');

		const item = await page.goto('/_/admin/collections/posts/00000000-0000-4000-8000-000000000000');
		expect(item?.status()).toBe(404);
		await expect(page.getByText('Item not found')).toBeVisible();

		// Nobody else sees what the admin panel has.
		const visitor = await (await browser.newContext({ storageState: undefined })).newPage();
		expect((await visitor.goto('/_/admin/nope'))?.status()).toBe(404);
		await expect(heading(visitor)).toHaveText('Page not found');
		await expect(visitor.getByRole('link', { name: 'Redirects' })).toBeHidden();
	});
});
