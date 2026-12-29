import { expect, test, type Page } from '@playwright/test';

const row = (page: Page, title: string) => page.getByRole('row').filter({ hasText: title });

async function openAdmin(page: Page) {
	await page.goto('/_/admin', { waitUntil: 'networkidle' });
}

async function createPage(page: Page, title: string, path: string) {
	await page.getByRole('button', { name: 'New page' }).click();
	await page.getByLabel('Title').fill(title);
	await page.getByLabel('Path').fill(path);
	await page.getByRole('button', { name: 'Create page' }).click();
}

async function openMenu(page: Page, title: string, item: 'Settings' | 'Delete') {
	await page.getByRole('button', { name: `More actions for ${title}` }).click();
	await page.getByRole('menuitem', { name: item }).click();
}

test('lists pages with their status', async ({ page }) => {
	await openAdmin(page);

	await expect(row(page, '/about')).toContainText('Published');
	await expect(row(page, '/draft')).toContainText('Draft');
});

test('creates, publishes, changes and deletes a page', async ({ page, request }) => {
	const status = async (path: string) => (await request.get(path)).status();
	await openAdmin(page);

	await createPage(page, 'Contact', 'contact/');
	await expect(row(page, 'Contact')).toContainText('Draft');
	await expect(page.getByRole('dialog')).toBeHidden();
	expect(await status('/contact')).toBe(404);

	await page.getByRole('button', { name: 'Publish Contact' }).click();
	await expect(row(page, 'Contact')).toContainText('Published');
	expect(await (await request.get('/contact')).text()).toContain('<title>Contact</title>');

	await openMenu(page, 'Contact', 'Settings');
	await expect(page.getByLabel('Path')).toHaveValue('/contact');
	await page.getByLabel('Title').fill('Get in touch');
	await page.getByLabel('Path').fill('/get-in-touch');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(row(page, 'Get in touch')).toContainText('Unpublished changes');
	expect(await status('/contact')).toBe(404);
	expect(await (await request.get('/get-in-touch')).text()).toContain('<title>Contact</title>');

	await page.getByRole('button', { name: 'Publish Get in touch' }).click();
	await expect(row(page, 'Get in touch')).toContainText('Published');
	expect(await (await request.get('/get-in-touch')).text()).toContain(
		'<title>Get in touch</title>'
	);

	await openMenu(page, 'Get in touch', 'Delete');
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect(row(page, 'Get in touch')).toBeVisible();

	await openMenu(page, 'Get in touch', 'Delete');
	await page.getByRole('button', { name: 'Delete page' }).click();
	await expect(row(page, 'Get in touch')).toBeHidden();
	expect(await status('/get-in-touch')).toBe(404);
});

test('explains what is wrong with a path', async ({ page }) => {
	await openAdmin(page);
	await createPage(page, 'Copy', '/about');
	await expect(page.getByText('There is already a page at "/about"')).toBeVisible();

	for (const [path, message] of [
		['/_/admin/x', 'reserved'],
		['/a?b=1', 'Use only letters'],
		['', 'Enter a path']
	] as const) {
		await page.getByLabel('Path').fill(path);
		await page.getByRole('button', { name: 'Create page' }).click();
		await expect(page.getByText(message)).toBeVisible();
	}

	// Opening it again starts over.
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'New page' }).click();
	await expect(page.getByLabel('Title')).toHaveValue('');
	await expect(page.getByText('Enter a path')).toBeHidden();

	await page.keyboard.press('Escape');
	await openMenu(page, 'Draft', 'Settings');
	await page.getByLabel('Path').fill('/about');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('There is already a page at "/about"')).toBeVisible();
});

test('refuses every change once the session is gone', async ({ page, context }) => {
	const session = await context.cookies();
	const actions = {
		create: () => createPage(page, 'Intruder', '/intruder'),
		edit: async () => {
			await openMenu(page, 'Draft', 'Settings');
			await page.getByLabel('Title').fill('Intruder');
			await page.getByRole('button', { name: 'Save' }).click();
		},
		publish: () => page.getByRole('button', { name: 'Publish Draft' }).click(),
		delete: async () => {
			await openMenu(page, 'Draft', 'Delete');
			await page.getByRole('button', { name: 'Delete page' }).click();
		}
	};

	for (const [name, action] of Object.entries(actions)) {
		await test.step(name, async () => {
			await openAdmin(page);
			await context.clearCookies();
			await action();
			await expect(page).toHaveURL('/_/admin/login');
			await context.addCookies(session);
		});
	}

	await openAdmin(page);
	await expect(row(page, '/draft')).toContainText('Draft');
	await expect(row(page, 'Intruder')).toBeHidden();
});

test('refuses to list pages for visitors', async ({ page, playwright, baseURL }) => {
	await openAdmin(page);
	const sent = page.waitForRequest((request) => request.url().includes('createPage'));
	await createPage(page, 'Copy', '/about');
	const url = (await sent).url().replace(/createPage.*/, 'listPages');

	const list = async (storageState?: string) => {
		const context = await playwright.request.newContext({ baseURL, storageState });
		return (await context.get(url)).text();
	};

	expect(await list('test-results/admin-session.json')).toContain('/about');

	const refused = await list();
	expect(refused).toContain('/_/admin/login');
	expect(refused).not.toContain('/about');
});
