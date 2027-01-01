import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog');

// One test, as there is only one such setting for the whole site.
test('shows visitors a message instead of the site', async ({ page, request, browser }) => {
	const open = async (path: string) => {
		const response = await request.get(path, { maxRedirects: 0 });
		return { status: response.status(), headers: response.headers(), html: await response.text() };
	};
	const setting = page.getByRole('main').getByRole('listitem').filter({ hasText: 'Maintenance' });
	const badge = page.getByRole('main').getByText('Maintenance mode', { exact: true }).first();
	const toggle = dialog(page).getByRole('switch', { name: 'Enable maintenance mode' });

	// Someone who has the site open already.
	const visitor = await (await browser.newContext({ storageState: undefined })).newPage();
	await visitor.goto('/', { waitUntil: 'networkidle' });

	await page.goto('/_/admin/settings', { waitUntil: 'networkidle' });
	await expect(setting).toContainText('Off');

	// The message can be prepared before it is needed.
	await button(page, 'Edit maintenance mode').click();
	await expect(dialog(page).getByLabel('Title')).toHaveValue("We'll be back soon");
	await dialog(page).getByLabel('Title').fill('');
	await button(page, 'Save').click();
	await expect(dialog(page).getByText('Enter a title')).toBeVisible();
	await dialog(page).getByLabel('Title').fill('Moving house');
	await dialog(page).getByLabel('Text').fill('First line\nSecond line');
	await button(page, 'Save').click();
	await expect(dialog(page)).toBeHidden();
	await expect(setting).toContainText('Off');
	expect((await open('/')).status).toBe(200);

	await button(page, 'Edit maintenance mode').click();
	await toggle.click();
	await button(page, 'Save').click();
	await expect(page.getByRole('alertdialog')).toBeVisible();
	await button(page, 'Cancel').click();
	await expect(page.getByRole('alertdialog')).toBeHidden();
	expect((await open('/')).status).toBe(200);
	await button(page, 'Save').click();
	await button(page, 'Turn on').click();
	await expect(dialog(page)).toBeHidden();
	await expect(setting).toContainText('On: visitors get “Moving house”');
	// In the header, without a reload.
	await expect(page.locator('header').getByText('Maintenance mode')).toBeVisible();

	for (const path of ['/', '/about', '/nope']) {
		const { status, headers, html } = await open(path);
		expect(status).toBe(503);
		expect(headers['retry-after']).toBe('3600');
		expect(headers['cache-control']).toBe('no-store');
		expect(headers.etag).toBeUndefined();
		expect(html).toContain('<title>Moving house</title>');
		expect(html).toContain('Second line');
		// Neither the layout nor any content.
		expect(html).not.toContain('<footer');
		expect(html).not.toContain('Pages built from blocks');
	}

	await visitor.getByRole('link', { name: 'About this page' }).click();
	await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('Moving house');
	await expect(visitor.getByRole('contentinfo')).toBeHidden();

	// Editors can go on, and see the site in the preview.
	expect((await page.goto('/_/preview/about'))?.status()).toBe(200);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('About the showcase');
	expect((await page.goto('/_/admin', { waitUntil: 'networkidle' }))?.status()).toBe(200);
	await expect(badge).toBeVisible();
	expect((await visitor.goto('/_/admin/login'))?.status()).toBe(200);

	await page.goto('/_/admin/settings', { waitUntil: 'networkidle' });
	await button(page, 'Edit maintenance mode').click();
	await expect(toggle).toBeChecked();
	await toggle.click();
	await button(page, 'Save').click();
	await expect(dialog(page)).toBeHidden();
	await expect(setting).toContainText('Off');
	await expect(page.locator('header').getByText('Maintenance mode')).toBeHidden();
	const back = await open('/about');
	expect(back.status).toBe(200);
	expect(back.html).toContain('About the showcase');
});
