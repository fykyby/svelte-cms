import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog');

async function openSettings(page: Page) {
	await page.goto('/_/admin', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: 'Site settings' }).click();
	await expect(page.getByRole('heading', { name: 'Site settings', level: 1 })).toBeVisible();
}

async function choosePage(page: Page, path: string) {
	await button(page, 'Change not found page').click();
	await dialog(page).getByRole('searchbox').fill(path);
	await dialog(page).getByRole('listitem').filter({ hasText: path }).getByRole('button').click();
}

// One test, as there is only one such page for the whole site.
test('chooses the page for addresses that lead nowhere', async ({ page, request, context }) => {
	const open = async (path: string) => {
		const response = await request.get(path);
		return { status: response.status(), html: await response.text() };
	};
	const setting = page.getByRole('main').getByRole('listitem').filter({ hasText: 'Not found' });

	await page.goto('/_/admin', { waitUntil: 'networkidle' });
	await button(page, 'New page').click();
	await dialog(page).getByLabel('Title').fill('Lost page');
	await dialog(page).getByLabel('Path').fill('/lost');
	await button(page, 'Create page').click();
	await expect(page.getByRole('heading', { name: 'Page: /lost' })).toBeVisible();
	const editor = page.url();

	await openSettings(page);
	await expect(setting).toContainText('/404');

	// It can't be one that needs an item to show.
	await button(page, 'Change not found page').click();
	await dialog(page).getByRole('searchbox').fill('[slug]');
	await expect(dialog(page).getByText('Nothing found.')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(dialog(page)).toBeHidden();

	await choosePage(page, '/lost');
	await expect(dialog(page)).toBeHidden();
	await expect(setting).toContainText('/lost (not used until it is published)');
	const draft = await open('/nope');
	expect(draft.status).toBe(404);
	expect(draft.html).not.toContain('Lost page');
	expect(draft.html).not.toContain('Nothing lives here');
	// The one before it is a normal page again.
	expect((await open('/404')).status).toBe(200);

	await page.goto(editor, { waitUntil: 'networkidle' });
	await button(page, 'Publish').click();
	await button(page, 'Publish page').click();
	await expect(page.getByText('Published', { exact: true })).toBeVisible();
	for (const path of ['/nope', '/lost']) {
		const live = await open(path);
		expect(live.status).toBe(404);
		// Another test changes the name of the site.
		expect(live.html).toContain('<title>Lost page - ');
	}

	await button(page, 'Delete').click();
	await button(page, 'Delete page').click();
	await expect(page.getByRole('alertdialog')).toContainText('Choose another one');
	await button(page, 'Cancel').click();

	await openSettings(page);
	await button(page, 'Change not found page').click();
	await button(page, 'Use none').click();
	await expect(setting).toContainText('None');
	expect((await open('/lost')).status).toBe(200);
	expect((await open('/nope')).status).toBe(404);

	await choosePage(page, '/404');
	await expect(setting).toContainText('/404');
	expect((await open('/nope')).html).toContain('Nothing lives here');

	await button(page, 'Change not found page').click();
	await context.clearCookies();
	await button(page, 'Use none').click();
	await expect(page).toHaveURL('/_/admin/login');
	expect((await open('/nope')).html).toContain('Nothing lives here');
});
