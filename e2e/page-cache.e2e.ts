import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog');

// One test, as there is only one such setting for the whole site.
test('keeps finished pages until something changes', async ({ page, playwright, baseURL }) => {
	const visitor = await playwright.request.newContext({ baseURL, storageState: undefined });
	const setting = page.getByRole('main').getByRole('listitem').filter({ hasText: 'Page Cache' });
	const openSettings = () => page.goto('/_/admin/settings', { waitUntil: 'networkidle' });

	await openSettings();
	await button(page, 'Edit page cache').click();
	await button(page, 'Clear cache').click();
	await expect(dialog(page).getByText('0 entries, 0 KB of')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(dialog(page)).toBeHidden();
	await expect(setting).toContainText('On: 0 entries');

	const first = await visitor.get('/about');
	const second = await visitor.get('/about');
	expect(second.headers()['cache-control']).toBe('private, no-cache');
	expect(await second.text()).toBe(await first.text());
	const same = await visitor.get('/about', {
		headers: { 'if-none-match': second.headers().etag ?? '' }
	});
	expect(same.status()).toBe(304);
	await visitor.get('/nope');
	// Someone who is logged in gets a page of their own, made from the same content.
	for (const path of ['/about', '/']) {
		const own = await page.request.get(path);
		expect(await own.text()).toContain('title="Your account"');
	}
	expect(await (await visitor.get('/about')).text()).not.toContain('title="Your account"');
	await openSettings();
	// The finished page and its content, and only the content of the home page.
	await expect(setting).toContainText('On: 3 entries,');

	await button(page, 'Edit page cache').click();
	await dialog(page).getByRole('combobox', { name: 'Maximum age' }).click();
	await page.getByRole('option', { name: '15 minutes' }).click();
	await button(page, 'Save').click();
	await expect(dialog(page)).toBeHidden();
	await expect(setting).toContainText('maximum age 15 minutes');

	await button(page, 'Edit page cache').click();
	await dialog(page).getByRole('switch', { name: 'Enable cache' }).click();
	await button(page, 'Save').click();
	await expect(setting).toContainText('Off');
	expect((await visitor.get('/about')).headers()['cache-control']).toBeUndefined();

	await button(page, 'Edit page cache').click();
	await dialog(page).getByRole('switch', { name: 'Enable cache' }).click();
	await button(page, 'Save').click();
	await expect(setting).toContainText('On: 0 entries');

	// Links inside the site only ask for the content of a page.
	const browser = page.context().browser();
	const guest = await (await browser?.newContext({ storageState: undefined, baseURL }))?.newPage();
	if (!guest) throw new Error('No browser');
	await guest.goto('/', { waitUntil: 'networkidle' });
	await guest.getByRole('link', { name: 'About this page' }).click();
	await expect(guest.getByRole('heading', { level: 1 })).toHaveText('About the showcase');
	await openSettings();
	// The home page and its content, and the content of the other one with the answer that has it.
	await expect(setting).toContainText('On: 4 entries');
	await guest.context().close();

	// A page can be left out. Its settings wait until it is published.
	const row = page.getByRole('row').filter({ has: page.getByRole('link', { name: '/about' }) });
	const choose = async (item: string) => {
		await button(page, 'Actions for /about').click();
		await page.getByRole('menuitem', { name: item, exact: true }).click();
	};
	for (const isLeftOut of [true, false]) {
		await page.goto('/_/admin/pages?search=%2Fabout', { waitUntil: 'networkidle' });
		await choose('Settings');
		await dialog(page).getByRole('switch', { name: 'Disable cache' }).click();
		await button(page, 'Save').click();
		await expect(row).toContainText('Unpublished changes');
		await choose('Publish');
		await button(page, 'Publish page').click();
		await expect(row).toContainText('Published');

		expect((await visitor.get('/about')).headers()['cache-control']).toBe(
			isLeftOut ? undefined : 'private, no-cache'
		);
	}
	await visitor.dispose();
});
