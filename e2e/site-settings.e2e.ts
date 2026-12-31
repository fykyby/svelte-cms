import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog');

async function openSettings(page: Page) {
	await page.goto('/_/admin', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: 'Site Settings', exact: true }).click();
	await expect(
		page.getByRole('heading', { name: 'Site Settings', exact: true, level: 1 })
	).toBeVisible();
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

test('makes the icons of the site from an image', async ({ page, request }) => {
	const square = (background: string, size = 400) =>
		sharp({ create: { width: size, height: size, channels: 3, background } })
			.png()
			.toBuffer();
	const upload = (name: string, buffer: Buffer) => ({ name, mimeType: 'image/png', buffer });
	/** The addresses of the icons that a page links to, by their size. */
	const readIcons = async (path: string) => {
		const html = await (await request.get(path)).text();
		const links = html.matchAll(
			/<link rel="([\w-]+)" sizes="(\w+)" href="([^"]+)" type="image\/png"/g
		);
		return Object.fromEntries([...links].map(([, rel, sizes, href]) => [`${rel} ${sizes}`, href]));
	};
	const setting = page.getByRole('main').getByRole('listitem').filter({ hasText: 'Favicon' });
	const files = page.getByRole('list', { name: 'Library' });

	expect(await readIcons('/')).toEqual({});
	expect((await request.get('/favicon.ico')).status()).toBe(200);

	await openSettings(page);
	await expect(setting).toContainText('None');
	await button(page, 'Change favicon').click();
	await button(page, 'Choose image').click();
	const picker = page.getByRole('dialog', { name: 'Choose an image' });
	await picker
		.getByLabel(/Drop images here/)
		.setInputFiles([
			upload('site-icon.png', await square('#ff0000')),
			upload('not-an-icon.png', await square('#00ff00'))
		]);
	await picker.getByRole('button', { name: 'site-icon', exact: true }).click();
	await expect(picker).toBeHidden();
	await button(page, 'Save').click();
	await expect(setting).toContainText('site-icon');
	// The admin has it too, without a reload.
	await expect(page.locator('link[rel="icon"]')).toHaveCount(2);

	const icons = await readIcons('/');
	expect(Object.keys(icons)).toEqual(['icon 32x32', 'icon 192x192', 'apple-touch-icon 180x180']);
	expect(await readIcons('/nope')).toEqual(icons);
	for (const [name, href = ''] of Object.entries(icons)) {
		// The second time, it was already made.
		for (let time = 0; time < 2; time++) {
			const response = await request.get(href);
			expect(response.headers()).toMatchObject({
				'content-type': 'image/png',
				'cache-control': expect.stringContaining('immutable')
			});
			const { format, width, height } = await sharp(await response.body()).metadata();
			expect(format).toBe('png');
			expect(name).toContain(`${width}x${height}`);
		}
	}

	// Nobody can have icons made of other images, or in other sizes.
	const icon = icons['icon 32x32'] ?? '';
	expect((await request.get(icon.replace('icon-32', 'icon-33'))).status()).toBe(404);
	await page.goto('/_/admin/media', { waitUntil: 'networkidle' });
	const other = await files
		.getByRole('button', { name: 'not-an-icon', exact: true })
		.locator('img')
		.getAttribute('src');
	expect((await request.get(other?.replace(/\d+\.webp$/, 'icon-32.png') ?? '')).status()).toBe(404);

	// Another file in its place has another address, so that browsers load it.
	await page
		.getByLabel('Replacement for site-icon')
		.setInputFiles(upload('site-icon.png', await square('#0000ff')));
	await expect.poll(async () => (await readIcons('/'))['icon 32x32']).not.toBe(icon);
	const replaced = (await readIcons('/'))['icon 32x32'] ?? '';
	const { dominant } = await sharp(await (await request.get(replaced)).body()).stats();
	expect(dominant.b).toBeGreaterThan(200);
	await expect.poll(async () => (await request.get(icon)).status()).toBe(404);

	await page.goto('/_/admin/media', { waitUntil: 'networkidle' });
	await files.getByRole('button', { name: 'site-icon', exact: true }).click();
	await dialog(page).getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByText('It is used in the site settings')).toBeVisible();
	await button(page, 'Delete image').click();
	await expect(files.getByRole('button', { name: 'site-icon', exact: true })).toBeHidden();
	expect(await readIcons('/')).toEqual({});
	expect((await request.get(replaced)).status()).toBe(404);
	await openSettings(page);
	await expect(setting).toContainText('None');
});

test('changes what breadcrumbs call the home page', async ({ page }) => {
	const setting = page.getByRole('listitem').filter({ has: button(page, 'Change breadcrumbs') });
	await openSettings(page);
	await expect(setting).toContainText('“Home”');
	await button(page, 'Change breadcrumbs').click();
	await dialog(page).getByLabel('Name of the home page').fill('Start');
	await button(page, 'Save').click();
	await expect(setting).toContainText('“Start”');

	await page.goto('/about');
	const trail = page.getByRole('navigation', { name: /breadcrumb/i });
	await expect(trail.getByRole('link', { name: 'Start' })).toHaveAttribute('href', '/');
});

test('says where customers can come, and when', async ({ page, request }) => {
	const setting = page.getByRole('listitem').filter({ has: button(page, 'Change locations') });
	await openSettings(page);
	await button(page, 'Change locations').click();
	const { getByLabel, getByRole } = {
		getByLabel: (name: string) => dialog(page).getByLabel(name, { exact: true }),
		getByRole: (name: string) => dialog(page).getByRole('button', { name })
	};
	await getByRole('Add').click();
	await getByLabel('Name, if it has one of its own').fill('Harbour office');
	await getByLabel('Street and number').fill('Quay 1');
	await getByLabel('Postal code').fill('80-001');
	await getByLabel('Country, as two letters such as PL').fill('Poland');
	await button(page, 'Save').click();
	await expect(dialog(page)).toContainText('Enter the two letters of the country');
	await expect(dialog(page)).toContainText('This field is required');
	await getByLabel('City').fill('Gdańsk');
	await getByLabel('Country, as two letters such as PL').fill('pl');
	await button(page, 'Save').click();
	await expect(dialog(page)).toBeHidden();
	await expect(setting).toContainText('Harbour office');

	// Search engines get it with the home page, and visitors where the app shows it.
	const html = await (await request.get('/')).text();
	expect(html).toContain('"streetAddress":"Quay 1"');
	expect(html).toContain('"@type":"LocalBusiness"');
	expect(await (await request.get('/about')).text()).not.toContain('streetAddress');
	await page.goto('/about');
	await expect(page.getByRole('contentinfo')).toContainText('Quay 1, 80-001 Gdańsk');

	await openSettings(page);
	await button(page, 'Change locations').click();
	await getByRole('Remove').click();
	await button(page, 'Save').click();
	await expect(dialog(page)).toBeHidden();
	await expect(setting).not.toContainText('Harbour office');
	expect(await (await request.get('/')).text()).not.toContain('LocalBusiness');
});
