import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

// The other tests look for "Hero" and "Call to action" when they add a block, so the names of shared
// blocks here must not have those in them.

const blocks = (page: Page) => page.getByRole('navigation', { name: 'Blocks' });
const panel = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const row = (page: Page, name: string) =>
	page.getByRole('row').filter({ has: page.getByRole('link', { name, exact: true }) });

async function createPage(page: Page, path: string) {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'New page' }).click();
	await page.getByLabel('Title').fill('Shared');
	await page.getByLabel('Path').fill(path);
	await page.getByRole('button', { name: 'Create page' }).click();
	await expect(page.getByRole('heading', { name: `Page: ${path}`, level: 1 })).toBeVisible();
}

async function addBlock(page: Page, search: string, option: string | RegExp) {
	await page.getByRole('button', { name: 'Add block' }).click();
	await page.getByPlaceholder('Search blocks').fill(search);
	await page.getByRole('option', { name: option }).click();
}

/** Opens the dialog for the name of a new shared block. */
async function startShared(page: Page) {
	await page.getByRole('button', { name: 'New shared block' }).click();
	await page.getByPlaceholder('Search blocks').fill('Hero');
	await page.getByRole('option', { name: 'Hero', exact: true }).click();
	await expect(page.getByRole('dialog').getByLabel('Name')).toBeFocused();
}

async function share(page: Page, title: string, name: string) {
	await addBlock(page, 'Hero', 'Hero');
	await panel(page, 'Hero').getByLabel('Title').fill(title);
	await button(page, 'Share Hero').click();
	await page.getByRole('dialog').getByLabel('Name').fill(name);
	await page.getByRole('dialog').getByRole('button', { name: 'Share block' }).click();
	await expect(panel(page, name)).toBeVisible();
}

async function save(page: Page) {
	await button(page, 'Save').click();
	await expect(button(page, 'Save')).toBeDisabled();
}

async function publishPage(page: Page) {
	await button(page, 'Publish').click();
	await page.getByRole('button', { name: 'Publish page' }).click();
	await expect(page.getByRole('alertdialog')).toBeHidden();
}

async function openShared(page: Page, name: string) {
	await page.goto(`/_/admin/shared-blocks?search=${encodeURIComponent(name)}`, {
		waitUntil: 'networkidle'
	});
	await page.getByRole('link', { name, exact: true }).click();
	await expect(page.getByRole('heading', { name: `Shared block: ${name}` })).toBeVisible();
}

test('changes a block on every page that has it', async ({ page, request }) => {
	const name = 'Newsletter on two sites';
	const paths = ['/shared-one', '/shared-two'];
	const html = async (path: string) => (await request.get(path)).text();

	await createPage(page, '/shared-one');
	await share(page, 'First text', name);
	await expect(blocks(page).getByRole('listitem').filter({ hasText: name })).toContainText(
		'Shared Hero'
	);
	await expect(panel(page, name)).toContainText('goes live together with the first page');
	await save(page);
	// Never published, so it goes live with the page.
	await publishPage(page);
	expect(await html('/shared-one')).toContain('First text');

	await createPage(page, '/shared-two');
	await addBlock(page, 'two sites', new RegExp(name));
	await save(page);
	await publishPage(page);
	expect(await html('/shared-two')).toContain('First text');

	await panel(page, name).getByRole('link', { name: 'Edit shared block' }).click();
	await page.getByLabel('Title').fill('Second text');
	await save(page);
	await expect(page.getByText('Unpublished changes')).toBeVisible();
	for (const path of paths) expect(await html(path)).toContain('First text');

	// Publishing a page doesn't change the block on the others.
	// The list of pages finds blocks that are shared, too.
	await page.goto('/_/admin/pages?search=shared-one&block=cta', { waitUntil: 'networkidle' });
	await expect(page.getByText('No pages found')).toBeVisible();
	await page.goto('/_/admin/pages?search=shared-one&block=hero', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: '/shared-one' }).click();
	await button(page, 'Settings').click();
	await page.getByRole('dialog').getByLabel('Title').fill('Renamed');
	await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('dialog')).toBeHidden();
	await publishPage(page);
	expect(await html('/shared-one')).toContain('First text');

	await openShared(page, name);
	await button(page, 'Publish').click();
	await expect(page.getByRole('alertdialog')).toContainText('all 2 live pages');
	await page.getByRole('button', { name: 'Publish block' }).click();
	await expect(page.getByText('Published', { exact: true })).toBeVisible();
	for (const path of paths) {
		expect(await html(path)).toContain('Second text');
		expect(await html(path)).not.toContain('First text');
	}
});

test('duplicates a shared block, and its place on a page', async ({ page }) => {
	const name = 'Duplicated note';
	await createPage(page, '/shared-duplicate');
	await share(page, 'Text to copy', name);
	await button(page, `Duplicate ${name}`).click();
	await expect(blocks(page).getByRole('listitem')).toContainText([name, name]);
	await save(page);

	await page.goto('/_/admin/shared-blocks?search=Duplicated', { waitUntil: 'networkidle' });
	await button(page, `Actions for ${name}`).click();
	await page.getByRole('menuitem', { name: 'Duplicate' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByLabel('Name').fill(name);
	await dialog.getByRole('button', { name: 'Duplicate block' }).click();
	await expect(dialog).toContainText('There is already a shared block named');
	await dialog.getByLabel('Name').fill('Duplicated again');
	await dialog.getByRole('button', { name: 'Duplicate block' }).click();
	await expect(page.getByRole('heading', { name: 'Shared block: Duplicated again' })).toBeVisible();
	await expect(page.getByLabel('Title')).toHaveValue('Text to copy');
});

test('detaches a block, and only deletes it once no page has it', async ({ page, request }) => {
	const name = 'Detached note';
	await createPage(page, '/shared-detach');
	await share(page, 'Copied text', name);
	await save(page);

	const remove = async () => {
		await page.goto('/_/admin/shared-blocks?search=Detached', { waitUntil: 'networkidle' });
		await button(page, `Actions for ${name}`).click();
		await page.getByRole('menuitem', { name: 'Delete' }).click();
		await page.getByRole('button', { name: 'Delete block' }).click();
	};
	await remove();
	await expect(page.getByRole('alert')).toContainText('still used on /shared-detach');
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect(row(page, name)).toContainText('Hero');

	await page.goto('/_/admin/pages?search=shared-detach', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: '/shared-detach' }).click();
	await button(page, `Detach ${name}`).click();
	await expect(panel(page, 'Hero').getByLabel('Title')).toHaveValue('Copied text');
	await save(page);
	await publishPage(page);

	await remove();
	await expect(page.getByText('Shared block deleted')).toBeVisible();
	await expect(row(page, name)).toBeHidden();
	expect(await (await request.get('/shared-detach')).text()).toContain('Copied text');
});

test('deletes a block from its editor', async ({ page }) => {
	const name = 'Short lived';
	await page.goto('/_/admin/shared-blocks', { waitUntil: 'networkidle' });
	await startShared(page);
	await page.getByRole('dialog').getByLabel('Name').fill(name);
	await page.getByRole('button', { name: 'Create block' }).click();
	await expect(page.getByRole('heading', { name: `Shared block: ${name}` })).toBeVisible();

	// Unsaved changes are kept when it isn't deleted, and nobody asks about them when it is.
	await page.getByLabel('Title').fill('Unsaved');
	await button(page, 'Delete').click();
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect(page.getByLabel('Title')).toHaveValue('Unsaved');

	await button(page, 'Delete').click();
	await page.getByRole('button', { name: 'Delete block' }).click();
	await expect(page).toHaveURL('/_/admin/shared-blocks');
	await expect(page.getByRole('heading', { name: 'Shared Blocks', level: 1 })).toBeVisible();
	await expect(page.getByRole('alertdialog')).toBeHidden();
	await expect(row(page, name)).toBeHidden();
});

test('creates and renames a block, and explains mistakes', async ({ page }) => {
	await page.goto('/_/admin/shared-blocks', { waitUntil: 'networkidle' });
	const dialog = page.getByRole('dialog');
	const create = async (name: string) => {
		await startShared(page);
		await dialog.getByLabel('Name').fill(name);
		await dialog.getByRole('button', { name: 'Create block' }).click();
	};

	await create('Opening times');
	await expect(page.getByRole('heading', { name: 'Shared block: Opening times' })).toBeVisible();
	await button(page, 'Publish').click();
	await expect(page.getByText('This field is required')).toBeVisible();

	await button(page, 'Rename').click();
	await dialog.getByLabel('Name').fill('Opening hours');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('heading', { name: 'Shared block: Opening hours' })).toBeVisible();

	await page.getByRole('link', { name: 'Back to shared blocks' }).click();
	await create('Opening hours');
	await expect(dialog).toContainText('There is already a shared block named "Opening hours"');
	await page.keyboard.press('Escape');

	// A page can't go live with it while it has mistakes.
	await createPage(page, '/shared-mistake');
	await addBlock(page, 'Opening', /Opening hours/);
	await save(page);
	await button(page, 'Publish').click();
	await page.getByRole('button', { name: 'Publish page' }).click();
	await expect(page.getByRole('alert')).toContainText('Shared block “Opening hours” is not valid');
});

test('is named when a file it has is about to be deleted', async ({ page }) => {
	const picture = {
		create: { width: 200, height: 100, channels: 3, background: '#808080' }
	} as const;
	const library = page.getByRole('list', { name: 'Library' });
	const image = library.getByRole('button', { name: 'in-shared', exact: true });
	const name = 'Banner with a picture';
	await createPage(page, '/shared-picture');
	await share(page, 'Banner', name);

	await openShared(page, name);
	await page.getByRole('button', { name: 'Choose image' }).click();
	await page.getByLabel(/Drop images here/).setInputFiles({
		name: 'in-shared.png',
		mimeType: 'image/png',
		buffer: await sharp(picture).png().toBuffer()
	});
	await image.click();
	await expect(page.getByRole('group', { name: 'Image' })).toContainText('in-shared');
	await save(page);

	await page.goto('/_/admin/media', { waitUntil: 'networkidle' });
	await image.click();
	await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByRole('alertdialog')).toContainText(
		`It is used in the shared block “${name}”, and`
	);
});

test('refuses visitors and changes once the session is gone', async ({ page, context }) => {
	const session = await context.cookies();
	await page.goto('/_/admin/shared-blocks', { waitUntil: 'networkidle' });
	await startShared(page);
	await page.getByRole('dialog').getByLabel('Name').fill('Intruding');
	await context.clearCookies();
	await page.getByRole('button', { name: 'Create block' }).click();
	await expect(page).toHaveURL('/_/admin/login');
	await page.goto('/_/admin/shared-blocks');
	await expect(page).toHaveURL('/_/admin/login');

	await context.addCookies(session);
	await page.goto('/_/admin/shared-blocks?search=Intruding');
	await expect(page.getByText(/No shared blocks/)).toBeVisible();
	await page.goto('/_/admin/shared-blocks/missing');
	await expect(page.getByText('Shared block not found')).toBeVisible();
});

test('has other settings on each page, which go live with that page', async ({ page }) => {
	const name = 'Note with settings';
	const paths = ['/shared-settings-one', '/shared-settings-two'] as const;
	const space = async (path: string, side: 'paddingTop' | 'paddingBottom') => {
		const visitor = await page.context().newPage();
		await visitor.goto(path);
		const value = await visitor
			.locator('[data-slot="hero"]')
			.evaluate((element, side) => parseFloat(getComputedStyle(element)[side]), side);
		await visitor.close();
		return value;
	};
	const setBelow = async (label: string, value: string) => {
		await page.getByRole('button', { name: `Settings of ${label}` }).click();
		await page.getByRole('dialog').getByRole('combobox', { name: 'Space below' }).click();
		await page.getByRole('option', { name: value }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Apply' }).click();
		await expect(page.getByRole('dialog')).toBeHidden();
	};

	await createPage(page, paths[0]);
	await addBlock(page, 'Hero', 'Hero');
	await panel(page, 'Hero').getByLabel('Title').fill('Same text');
	await setBelow('Hero', 'None');
	await expect(button(page, 'Settings of Hero, 1 changed')).toBeVisible();

	// The place on the page keeps its settings.
	await button(page, 'Share Hero').click();
	await page.getByRole('dialog').getByLabel('Name').fill(name);
	await page.getByRole('dialog').getByRole('button', { name: 'Share block' }).click();
	await expect(button(page, `Settings of ${name}, 1 changed`)).toBeVisible();
	await save(page);
	await publishPage(page);

	await createPage(page, paths[1]);
	await addBlock(page, 'with settings', new RegExp(name));
	await expect(button(page, `Settings of ${name}`)).toBeVisible();
	await save(page);
	await publishPage(page);

	expect(await space(paths[0], 'paddingBottom')).toBe(0);
	expect(await space(paths[0], 'paddingTop')).toBeGreaterThan(0);
	expect(await space(paths[1], 'paddingBottom')).toBeGreaterThan(0);

	// Part of the draft until the page is published.
	await setBelow(name, 'None');
	await expect(button(page, 'Save')).toBeEnabled();
	await save(page);
	expect(await space(paths[1], 'paddingBottom')).toBeGreaterThan(0);
	await publishPage(page);
	expect(await space(paths[1], 'paddingBottom')).toBe(0);

	await button(page, `Detach ${name}`).click();
	await button(page, 'Settings of Hero, 1 changed').click();
	await page.getByRole('dialog').getByRole('button', { name: 'Reset' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Apply' }).click();
	await expect(button(page, 'Settings of Hero')).toBeVisible();
});
