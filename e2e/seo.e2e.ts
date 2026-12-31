import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const offer = (page: Page) => page.getByRole('dialog', { name: 'Redirect the old path?' });

async function createPage(page: Page, title: string, path: string) {
	await page.goto('/_/admin', { waitUntil: 'networkidle' });
	await button(page, 'New page').click();
	await page.getByLabel('Title').fill(title);
	await page.getByLabel('Path').fill(path);
	await button(page, 'Create page').click();
	await expect(page.getByRole('heading', { name: `Page: ${path}` })).toBeVisible();
}

async function publish(page: Page) {
	await button(page, 'Publish').click();
	await button(page, 'Publish page').click();
	await expect(page.getByText('Published', { exact: true })).toBeVisible();
}

test('shows how a page looks in search results', async ({ page }) => {
	await page.goto('/_/admin', { waitUntil: 'networkidle' });
	await button(page, 'New page').click();
	const preview = page.getByRole('region', { name: 'Search result preview' });
	await expect(preview).toContainText('No title yet');

	await page.getByLabel('Path').fill('/seo-preview/deep');
	await page.getByLabel('Title').fill('A page');
	await expect(preview).toContainText('localhost:4173 › seo-preview › deep');
	// As the layout writes it.
	await expect(preview).toContainText('A page - ');
	await expect(preview).toContainText('Without a description');

	await page.getByLabel('Description').fill('word '.repeat(40));
	await expect(preview).toContainText('Description: 199 of about 160 characters, may be cut off');
	await expect(preview).toContainText('word …');

	await page.getByRole('switch', { name: 'Show in search engines' }).click();
	await expect(preview).toBeHidden();
});

test('lists what could be better, with links to the editors', async ({ page }) => {
	await createPage(page, 'Unfinished', '/0-seo-check');
	const row = page.getByRole('row').filter({ hasText: '/0-seo-check' });
	const openCheck = async () => {
		await page.getByRole('link', { name: 'SEO check' }).click();
		await expect(page.getByRole('heading', { name: 'SEO check', level: 1 })).toBeVisible();
		await expect(page.getByRole('table')).toBeVisible();
	};
	await openCheck();
	await expect(row).toBeHidden();

	await page.goBack();
	await publish(page);
	await openCheck();
	const problems = row.getByRole('cell').last();
	await expect(problems).toContainText('No description');
	await expect(problems).toContainText('Nothing on the site links to it');

	await button(page, 'Problem').click();
	await page.getByRole('menuitemradio', { name: 'Not linked' }).click();
	await expect(page).toHaveURL('/_/admin/seo?problem=unlinked');
	await expect(row).toBeVisible();

	await row.getByRole('link').click();
	await button(page, 'Settings').click();
	await page.getByLabel('Description').fill('What this page is about.');
	await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('dialog')).toBeHidden();
	await publish(page);
	await openCheck();
	await expect(problems).not.toContainText('No description');
});

test('offers a redirect when a live page goes away', async ({ page, request }) => {
	const open = async (path: string) => {
		const response = await request.get(path, { maxRedirects: 0 });
		return [response.status(), response.headers().location];
	};
	await createPage(page, 'Leaving', '/seo-leaving');
	await publish(page);

	await button(page, 'Unpublish').click();
	await button(page, 'Unpublish page').click();
	await expect(offer(page)).toContainText('/seo-leaving');
	await offer(page).getByRole('button', { name: 'Create redirect' }).click();
	await expect(offer(page)).toContainText('Enter where it goes');
	await offer(page).getByLabel('To').fill('/seo-leaving');
	await offer(page).getByRole('button', { name: 'Create redirect' }).click();
	await expect(offer(page).getByRole('alert')).toContainText('must lead to a different path');
	await offer(page).getByLabel('To').fill('/about');
	await offer(page).getByRole('button', { name: 'Create redirect' }).click();
	await expect(offer(page)).toBeHidden();
	expect(await open('/seo-leaving')).toEqual([302, '/about']);

	// Back again, and gone for good. It has a redirect already.
	await publish(page);
	expect((await open('/seo-leaving'))[0]).toBe(200);
	await button(page, 'Delete').click();
	await button(page, 'Delete page').click();
	await expect(page).toHaveURL('/_/admin');
	await expect(offer(page)).toBeHidden();
	expect(await open('/seo-leaving')).toEqual([302, '/about']);

	await createPage(page, 'Leaving too', '/seo-leaving-too');
	await publish(page);
	await button(page, 'Delete').click();
	await button(page, 'Delete page').click();
	await offer(page).getByLabel('To').fill('/about');
	await offer(page).getByRole('button', { name: 'Create redirect' }).click();
	await expect(page).toHaveURL('/_/admin');
	expect(await open('/seo-leaving-too')).toEqual([301, '/about']);
});
