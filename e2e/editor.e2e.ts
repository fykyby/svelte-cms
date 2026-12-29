import { expect, test, type Page } from '@playwright/test';
import { drag } from './drag.js';

/** The form of the selected block. */
const form = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const blocks = (page: Page) => page.getByRole('navigation', { name: 'Blocks' });
const row = (page: Page, name: string) => blocks(page).getByRole('listitem', { name, exact: true });
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });
const publish = (page: Page) => page.getByRole('button', { name: 'Publish', exact: true });

async function publishPage(page: Page) {
	await publish(page).click();
	await page.getByRole('button', { name: 'Publish page' }).click();
}

async function createPage(page: Page, title: string, path: string) {
	await page.goto('/_/admin', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'New page' }).click();
	await page.getByLabel('Title').fill(title);
	await page.getByLabel('Path').fill(path);
	await page.getByRole('button', { name: 'Create page' }).click();
	await expect(page.getByRole('heading', { name: `Page ${path}`, level: 1 })).toBeVisible();
	await expect(page).toHaveTitle(`Page ${path} - CMS`);
}

async function addBlock(page: Page, name: string, title: string) {
	await page.getByRole('button', { name: 'Add block' }).click();
	await page.getByPlaceholder('Search blocks').fill(name.slice(0, 4));
	await page.getByRole('option', { name }).click();
	await form(page, name).getByLabel('Title').fill(title);
}

test('builds, saves, publishes and unpublishes a page', async ({ page, request }) => {
	const status = async () => (await request.get('/editor-build')).status();
	const html = async () => (await request.get('/editor-build')).text();
	await createPage(page, 'Built', '/editor-build');
	await expect(page.getByText('This page is empty')).toBeVisible();
	await expect(save(page)).toBeDisabled();

	await addBlock(page, 'Hero', 'First title');
	await addBlock(page, 'Call to action', 'Second title');
	await expect(row(page, 'Hero')).toContainText('First title');
	await expect(publish(page)).toBeDisabled();

	await save(page).click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await expect(save(page)).toBeDisabled();
	expect(await status()).toBe(404);

	await publish(page).click();
	const question = page.getByRole('alertdialog', { name: 'Publish /editor-build?' });
	await expect(question).toContainText('Everyone will be able to open the page');
	await question.getByRole('button', { name: 'Cancel' }).click();
	await expect(question).toBeHidden();
	expect(await status()).toBe(404);

	await publishPage(page);
	await expect(page.getByText('is live')).toBeVisible();
	await expect(publish(page)).toBeDisabled();
	expect(await html()).toMatch(/First title[\s\S]*Second title/);

	// A change goes live once it is saved and published.
	await row(page, 'Hero').getByRole('button', { name: 'First title' }).click();
	await form(page, 'Hero').getByLabel('Title').fill('Changed title');
	await expect(publish(page)).toBeDisabled();
	await save(page).click();
	await expect(page.getByText('Unpublished changes')).toBeVisible();
	expect(await html()).toContain('First title');
	await publishPage(page);
	await expect(page.getByText('Published', { exact: true })).toBeVisible();
	await expect(publish(page)).toBeDisabled();
	expect(await html()).toContain('Changed title');

	await page.getByRole('button', { name: 'Unpublish' }).click();
	await page.getByRole('button', { name: 'Unpublish page' }).click();
	await expect(page.getByText('is no longer live')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Unpublish' })).toBeHidden();
	expect(await status()).toBe(404);

	await page.reload({ waitUntil: 'networkidle' });
	await expect(form(page, 'Hero').getByLabel('Title')).toHaveValue('Changed title');
	await publishPage(page);
	await expect(page.getByText('Published', { exact: true })).toBeVisible();
	await expect(publish(page)).toBeDisabled();
	expect(await status()).toBe(200);
});

test('reorders blocks by dragging and with the keyboard', async ({ page }) => {
	const order = () => blocks(page).getByRole('listitem');
	await createPage(page, 'Order', '/editor-order');
	await addBlock(page, 'Hero', 'One');
	await addBlock(page, 'Call to action', 'Two');

	await drag(page, row(page, 'Call to action'), row(page, 'Hero'));
	await expect(order()).toContainText(['Two', 'One']);
	// The form still belongs to the block that was selected.
	await expect(form(page, 'Call to action').getByLabel('Title')).toHaveValue('Two');

	const handle = row(page, 'Call to action').getByRole('button', { name: /^Move/ });
	await handle.press('ArrowDown');
	await expect(order()).toContainText(['One', 'Two']);
	await expect(handle).toBeFocused();
	await handle.press('ArrowDown');
	await expect(order()).toContainText(['One', 'Two']);

	// Escape puts it back.
	await handle.hover();
	await page.mouse.down();
	await page.mouse.move(0, 0, { steps: 5 });
	await page.keyboard.press('Escape');
	await page.mouse.up();
	await expect(order()).toContainText(['One', 'Two']);

	await save(page).click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await page.reload();
	await expect(order()).toContainText(['One', 'Two']);

	await page.waitForLoadState('networkidle');
	await row(page, 'Call to action')
		.getByRole('button', { name: /^Remove/ })
		.click();
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect(order()).toContainText(['One', 'Two']);

	// The form stays on the first block, as another one is removed.
	await row(page, 'Call to action')
		.getByRole('button', { name: /^Remove/ })
		.click();
	await page.getByRole('button', { name: 'Remove block' }).click();
	await expect(order()).toHaveCount(1);
	await expect(form(page, 'Hero')).toBeVisible();

	await form(page, 'Hero').getByRole('button', { name: 'Remove Hero' }).click();
	await page.getByRole('button', { name: 'Remove block' }).click();
	await expect(page.getByText('This page is empty')).toBeVisible();
	await save(page).click();
	await expect(page.getByText('Draft', { exact: true })).toBeVisible();
});

test('finds blocks by their name', async ({ page }) => {
	await createPage(page, 'Search', '/editor-search');
	await page.getByRole('button', { name: 'Add block' }).click();
	await expect(page.getByRole('option')).toHaveCount(2);

	const search = page.getByPlaceholder('Search blocks');
	await search.fill('action');
	await expect(page.getByRole('option')).toHaveText(['Call to action']);
	await search.fill('nothing like this');
	await expect(page.getByText('No blocks found.')).toBeVisible();
	await search.fill('hero');
	await search.press('Enter');
	await expect(form(page, 'Hero')).toBeVisible();
});

test('edits a list inside a block', async ({ page }) => {
	await createPage(page, 'Lists', '/editor-lists');
	await addBlock(page, 'Hero', 'Lists');
	const list = form(page, 'Hero').getByRole('group', { name: 'Buttons' });
	const item = (index: number) => list.getByRole('listitem', { name: `Buttons ${index}` });

	for (const [index, label] of ['First', 'Second', 'Third'].entries()) {
		await list.getByRole('button', { name: 'Add to Buttons' }).click();
		await expect(item(index + 1).getByLabel('Label')).toBeFocused();
		await item(index + 1)
			.getByLabel('Label')
			.fill(label);
		await item(index + 1)
			.getByLabel('Link')
			.fill('/about');
		await item(index + 1)
			.getByRole('button', { name: label, exact: true })
			.click();
		await expect(item(index + 1).getByLabel('Label')).toBeHidden();
	}

	await drag(page, item(1), item(3));
	await expect(list.getByRole('listitem')).toContainText(['Second', 'Third', 'First']);

	await item(2).getByRole('button', { name: 'Remove' }).click();
	await expect(list.getByRole('listitem')).toContainText(['Second', 'First']);

	await list.getByRole('button', { name: 'Buttons 2', exact: true }).click();
	await expect(item(1)).toBeHidden();

	await save(page).click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await page.reload();
	await expect(list.getByRole('listitem')).toContainText(['Second', 'First']);
});

test('the block list fits in the window, and scrolls while dragging', async ({ page }) => {
	const titles = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
	const addButton = blocks(page).getByRole('button', { name: 'Add block' });
	const items = blocks(page).getByRole('listitem');

	/** How far the list ends from the bottom of the window. */
	const roomBelow = async () => {
		const list = await blocks(page).boundingBox();
		return (page.viewportSize()?.height ?? 0) - ((list?.y ?? 0) + (list?.height ?? 0));
	};

	await page.setViewportSize({ width: 1280, height: 520 });
	await createPage(page, 'Long', '/editor-long-list');
	for (const title of titles) await addBlock(page, 'Hero', title);

	await page.evaluate(() => window.scrollTo(0, 0));
	await expect(addButton).toBeInViewport({ ratio: 1 });
	expect(await roomBelow()).toBe(24);

	await items.first().scrollIntoViewIfNeeded();
	await items.first().getByRole('button', { name: /^Move/ }).hover();
	await page.mouse.down();
	const { x, y } = (await addButton.boundingBox()) ?? { x: 0, y: 0 };
	await page.mouse.move(x + 20, y, { steps: 8 });
	await expect(items.last()).toBeInViewport({ ratio: 1 });
	expect(await page.evaluate(() => window.scrollY)).toBe(0);
	await page.mouse.up();
	await expect(items).toContainText([...titles.slice(1), 'One']);

	// On a phone the buttons above it take more rows.
	await page.setViewportSize({ width: 390, height: 640 });
	await page.getByRole('button', { name: 'All blocks' }).click();
	await expect(addButton).toBeInViewport({ ratio: 1 });
	expect(await roomBelow()).toBe(24);

	// Too low for a list that is still useful, so the page scrolls.
	await page.setViewportSize({ width: 1280, height: 250 });
	await expect.poll(async () => (await blocks(page).boundingBox())?.height).toBe(256);
});

test('works on a phone', async ({ page }) => {
	await createPage(page, 'Phone', '/editor-phone');
	await page.setViewportSize({ width: 390, height: 780 });
	await addBlock(
		page,
		'Hero',
		'A title that is much too long to fit next to the name of the block'
	);

	await expect(blocks(page)).toBeHidden();
	expect((await form(page, 'Hero').boundingBox())?.x).toBe(24);
	expect((await form(page, 'Hero').boundingBox())?.width).toBe(342);

	await page.getByRole('button', { name: 'All blocks' }).click();
	await expect(form(page, 'Hero')).toBeHidden();
	expect((await blocks(page).boundingBox())?.width).toBe(342);

	await row(page, 'Hero').getByRole('button', { name: 'much too long' }).click();
	await expect(form(page, 'Hero')).toBeVisible();
});

test('saves mistakes, but only publishes once they are fixed', async ({ page, request }) => {
	await createPage(page, 'Wrong', '/editor-wrong');
	await addBlock(page, 'Hero', '');
	await form(page, 'Hero').getByRole('button', { name: 'Add to Buttons' }).click();
	await form(page, 'Hero').getByLabel('Label').fill('Run');
	await form(page, 'Hero').getByLabel('Link').fill('javascript:alert(1)');
	await expect(page.getByText('This field is required')).toBeHidden();

	// The mistakes are in another block, in a folded item.
	await form(page, 'Hero').getByRole('button', { name: 'Run', exact: true }).click();
	await addBlock(page, 'Call to action', 'Fine');
	await save(page).click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await expect(page.getByText('This field is required')).toBeHidden();

	// The server refuses it, too: the list doesn't know about the mistakes.
	const editor = page.url();
	await page.goto('/_/admin', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Actions for /editor-wrong' }).click();
	await page.getByRole('menuitem', { name: 'Publish' }).click();
	await page.getByRole('button', { name: 'Publish page' }).click();
	await expect(page.getByRole('alertdialog').getByRole('alert')).toContainText('Block 1 (Hero)');
	expect((await request.get('/editor-wrong')).status()).toBe(404);

	// What was typed is still there, even though it isn't allowed.
	await page.goto(editor, { waitUntil: 'networkidle' });
	await publish(page).click();
	await expect(page.getByRole('alertdialog')).toBeHidden();
	await expect(page.getByText('Some fields need your attention')).toBeVisible();
	await expect(page.getByText('This field is required')).toBeVisible();
	await expect(page.getByText('This value is not allowed')).toBeVisible();
	await expect(form(page, 'Hero').getByLabel('Title')).toBeFocused();
	await expect(form(page, 'Hero').getByLabel('Link')).toHaveValue('javascript:alert(1)');

	await form(page, 'Hero').getByLabel('Title').fill('Right');
	await form(page, 'Hero').getByLabel('Link').fill('/about');
	await expect(page.getByText('This field is required')).toBeHidden();
	await save(page).click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await publishPage(page);
	await expect(page.getByText('is live')).toBeVisible();
	expect(await (await request.get('/editor-wrong')).text()).toContain('Right');
});

test('keeps unsaved blocks when the settings are changed', async ({ page }) => {
	await createPage(page, 'Settings', '/editor-settings');
	await addBlock(page, 'Hero', 'Unsaved');

	const dialog = page.getByRole('dialog');
	await page.getByRole('button', { name: 'Settings' }).click();
	await dialog.getByLabel('Title').fill('Renamed');
	await dialog.getByLabel('Description').fill('About "quotes" & more');
	await dialog.getByLabel('Path').fill('/editor-renamed');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('heading', { name: '/editor-renamed', level: 1 })).toBeVisible();
	await expect(form(page, 'Hero').getByLabel('Title')).toHaveValue('Unsaved');
	await expect(page.getByText('Unsaved changes')).toBeVisible();

	await expect(dialog).toBeHidden();
	await save(page).click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await publishPage(page);
	await expect(page.getByText('Published', { exact: true })).toBeVisible();

	const visit = page.getByRole('link', { name: 'Visit page' });
	await expect(visit).toHaveAttribute('href', '/editor-renamed');
	const [live] = await Promise.all([page.waitForEvent('popup'), visit.click()]);
	await expect(live).toHaveTitle('Renamed - Svelte CMS');
	await expect(live.locator('meta[name="description"]')).toHaveAttribute(
		'content',
		'About "quotes" & more'
	);
	await expect(live.getByRole('heading', { name: 'Unsaved' })).toBeVisible();

	const left = async (name: string) =>
		(await page.getByRole('button', { name, exact: true }).boundingBox())?.x ?? NaN;
	expect(await left('Publish')).toBeLessThan(await left('Save'));
	expect(await left('Save')).toBeLessThan(await left('Settings'));

	// Every button is still there on a phone.
	await page.setViewportSize({ width: 390, height: 800 });
	for (const name of ['Settings', 'Unpublish', 'Save', 'Publish']) {
		await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
	}
	await expect(visit).toBeInViewport({ ratio: 1 });
});

test('the header keeps its height, and cuts off a long title', async ({ page }) => {
	const height = async () => (await page.locator('header').boundingBox())?.height;
	await page.goto('/_/admin/layouts', { waitUntil: 'networkidle' });
	const usual = await height();

	await createPage(page, 'Long', `/editor-long-${'very-'.repeat(40)}end`);
	const title = page.getByRole('heading', { level: 1 });
	const isCut = () => title.evaluate((element) => element.scrollWidth > element.clientWidth);
	for (const width of [1280, 390]) {
		await page.setViewportSize({ width, height: 800 });
		expect(await height()).toBe(usual);
		expect(await isCut()).toBe(true);
		const badge = await page.locator('header').getByText('Draft').boundingBox();
		expect((badge?.x ?? 0) + (badge?.width ?? 0)).toBeCloseTo(width - 24, 0);
		await expect(title).toHaveCSS('text-overflow', 'ellipsis');
		await expect(page.locator('header').getByText('Draft')).toBeInViewport({ ratio: 1 });
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
	}
});

test('asks before leaving with unsaved changes', async ({ page }) => {
	await createPage(page, 'Leaving', '/editor-leaving');
	await addBlock(page, 'Hero', 'Unsaved');
	const back = page.getByRole('link', { name: 'Back to pages' });

	await back.click();
	await page.getByRole('button', { name: 'Stay here' }).click();
	await expect(form(page, 'Hero').getByLabel('Title')).toHaveValue('Unsaved');

	await back.click();
	await page.getByRole('button', { name: 'Leave' }).click();
	await expect(page).toHaveURL('/_/admin');

	await page.getByRole('link', { name: '/editor-leaving' }).click();
	await expect(page.getByText('This page is empty')).toBeVisible();
	await back.click();
	await expect(page).toHaveURL('/_/admin');
});

test('deletes a page, and leads back to the list', async ({ page, request }) => {
	await createPage(page, 'Short lived', '/editor-delete');
	await addBlock(page, 'Hero', 'Going away');
	await save(page).click();
	await expect(save(page)).toBeDisabled();
	await publishPage(page);
	expect((await request.get('/editor-delete')).status()).toBe(200);

	// From a search, to see that the list is still the same afterwards.
	await page.goto('/_/admin?search=editor-delete', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: '/editor-delete' }).click();

	// Unsaved changes are kept when it isn't deleted, and nobody asks about them when it is.
	const title = form(page, 'Hero').getByLabel('Title');
	await title.fill('Unsaved');
	const remove = page.getByRole('button', { name: 'Delete', exact: true });
	await remove.click();
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect(title).toHaveValue('Unsaved');

	await remove.click();
	await page.getByRole('button', { name: 'Delete page' }).click();
	await expect(page).toHaveURL('/_/admin?search=editor-delete');
	await expect(page.getByText('No pages found')).toBeVisible();
	await expect(page.getByRole('alertdialog')).toBeHidden();
	expect((await request.get('/editor-delete')).status()).toBe(404);
});

test('saves nothing once the session is gone, and keeps the changes', async ({ page, context }) => {
	const session = await context.cookies();
	await createPage(page, 'Expired', '/editor-expired');
	await addBlock(page, 'Hero', 'Precious');

	await context.clearCookies();
	await save(page).click();
	await expect(page.getByText("You're logged out")).toBeVisible();
	await expect(page.getByText('Draft saved')).toBeHidden();

	await page.getByRole('button', { name: 'Stay here' }).click();
	await context.addCookies(session);
	await save(page).click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await page.reload();
	await expect(form(page, 'Hero').getByLabel('Title')).toHaveValue('Precious');
});

test('keeps the changes when saving fails', async ({ page }) => {
	await createPage(page, 'Offline', '/editor-offline');
	await addBlock(page, 'Hero', 'Precious');

	await page.route(/savePage/, (route) => route.abort());
	await save(page).click();
	await expect(page.getByText('They are still here')).toBeVisible();
	await expect(form(page, 'Hero').getByLabel('Title')).toHaveValue('Precious');

	await page.unroute(/savePage/);
	await save(page).click();
	await expect(page.getByText('Draft saved')).toBeVisible();
});

test('only opens pages that exist, and only for the admin', async ({ page, context }) => {
	for (const id of ['nonsense', '00000000-0000-4000-8000-000000000000']) {
		await page.goto(`/_/admin/pages/${id}`);
		await expect(page.getByText('Page not found')).toBeVisible();
	}

	await context.clearCookies();
	await page.goto('/_/admin/pages/nonsense');
	await expect(page).toHaveURL('/_/admin/login');
});
