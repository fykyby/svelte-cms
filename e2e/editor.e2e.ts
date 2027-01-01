import { expect, test, type Locator, type Page } from '@playwright/test';
import { drag } from './drag.js';
import { linkInput, typeLink } from './link.js';
import { skipRedirect } from './redirect.js';

/** The form of the selected block. */
const form = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const blocks = (page: Page) => page.getByRole('navigation', { name: 'Blocks' });
const row = (page: Page, name: string) =>
	blocks(page)
		.getByRole('listitem')
		.filter({ has: page.getByRole('button', { name: `Move ${name}`, exact: true }) });
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });
const publish = (page: Page) => page.getByRole('button', { name: 'Publish', exact: true });

async function publishPage(page: Page) {
	await publish(page).click();
	await page.getByRole('button', { name: 'Publish page' }).click();
}

/** Opens the menu of a block in the list. */
async function choose(page: Page, block: string, action: string) {
	await row(page, block)
		.getByRole('button', { name: `Actions for ${block}` })
		.click();
	await page.getByRole('menuitem', { name: action }).click();
}

async function createPage(page: Page, title: string, path: string) {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'New page' }).click();
	await page.getByLabel('Title').fill(title);
	await page.getByLabel('Path').fill(path);
	await page.getByRole('button', { name: 'Create page' }).click();
	await expect(page.getByRole('heading', { name: `Page: ${path}`, level: 1 })).toBeVisible();
	await expect(page).toHaveTitle(`Page: ${path} - CMS`);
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
	await skipRedirect(page);
	await expect(page.getByRole('button', { name: 'Unpublish' })).toBeHidden();
	expect(await status()).toBe(404);

	await page.reload({ waitUntil: 'networkidle' });
	await expect(form(page, 'Hero').getByLabel('Title')).toHaveValue('Changed title');
	await publishPage(page);
	await expect(page.getByText('Published', { exact: true })).toBeVisible();
	await expect(publish(page)).toBeDisabled();
	expect(await status()).toBe(200);
});

test('discards a draft, unsaved changes and settings included', async ({ page, request }) => {
	const discard = page.getByTitle('Discard draft');
	const title = form(page, 'Hero').getByLabel('Title');
	await createPage(page, 'Discarded', '/editor-discard');
	await addBlock(page, 'Hero', 'Live title');
	await save(page).click();
	await expect(save(page)).toBeDisabled();
	await expect(discard).toBeHidden();
	await publishPage(page);
	await expect(page.getByText('Published', { exact: true })).toBeVisible();
	await expect(discard).toBeDisabled();

	await page.getByRole('button', { name: 'Settings', exact: true }).click();
	await page.getByRole('dialog').getByLabel('Title').fill('Other name');
	await page.getByRole('dialog').getByRole('button', { name: /^Save/ }).click();
	await expect(page.getByRole('dialog')).toBeHidden();
	await title.fill('Saved title');
	await addBlock(page, 'Call to action', 'Another block');
	await save(page).click();
	await expect(page.getByText('Unpublished changes')).toBeVisible();
	await row(page, 'Hero').getByRole('button', { name: 'Saved title' }).click();
	await title.fill('Unsaved title');

	const question = page.getByRole('alertdialog', { name: 'Discard the draft of /editor-discard?' });
	await discard.click();
	await question.getByRole('button', { name: 'Cancel' }).click();
	await expect(question).toBeHidden();
	await expect(title).toHaveValue('Unsaved title');

	await discard.click();
	await question.getByRole('button', { name: 'Discard draft' }).click();
	await expect(page.getByText('Draft discarded')).toBeVisible();
	await expect(title).toHaveValue('Live title');
	await expect(blocks(page).getByRole('listitem')).toHaveCount(1);
	await expect(page.getByText('Published', { exact: true })).toBeVisible();
	await expect(save(page)).toBeDisabled();
	await expect(discard).toBeDisabled();

	// It is saved, and the editor can go on from there.
	await page.reload({ waitUntil: 'networkidle' });
	await expect(title).toHaveValue('Live title');
	await title.fill('Next title');
	await save(page).click();
	await expect(page.getByText('Unpublished changes')).toBeVisible();
	expect(await (await request.get('/editor-discard')).text()).toContain('Live title');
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
	await handle.press('Space');
	await page.keyboard.press('ArrowDown');
	await expect(order()).toContainText(['One', 'Two']);
	await expect(handle).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Space');
	await expect(order()).toContainText(['One', 'Two']);
	await expect(handle).toBeFocused();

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
	await choose(page, 'Call to action', 'Remove');
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect(order()).toContainText(['One', 'Two']);

	// The open block stays open when it moves, also if nobody clicked it since the page loaded.
	await expect(form(page, 'Hero').getByLabel('Title')).toHaveValue('One');
	await drag(page, row(page, 'Call to action'), row(page, 'Hero'));
	await expect(order()).toContainText(['Two', 'One']);
	await expect(form(page, 'Hero').getByLabel('Title')).toHaveValue('One');
	await drag(page, row(page, 'Hero'), row(page, 'Call to action'));
	await expect(order()).toContainText(['One', 'Two']);

	// The form stays on the first block, as another one is removed.
	await choose(page, 'Call to action', 'Remove');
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
	// The tests that run at the same time can add shared blocks, which are in a group of their own.
	await expect(page.getByRole('group', { name: 'New' }).getByRole('option')).toHaveCount(7);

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
	const list = form(page, 'Hero').getByRole('group', { name: 'Buttons', exact: true });
	const item = (index: number) => list.getByRole('group', { name: `Buttons ${index}` });

	for (const [index, label] of ['First', 'Second', 'Third'].entries()) {
		await list.getByRole('button', { name: 'Add to Buttons' }).click();
		await expect(item(index + 1).getByLabel('Label')).toBeFocused();
		await item(index + 1)
			.getByLabel('Label')
			.fill(label);
		await typeLink(item(index + 1), '/about');
		await item(index + 1)
			.getByRole('button', { name: label, exact: true })
			.click();
		await expect(item(index + 1).getByLabel('Label')).toBeHidden();
	}

	await drag(page, item(1), item(3));
	await expect(list.getByRole('listitem')).toContainText(['Second', 'Third', 'First']);

	// An unfolded one stays unfolded when it moves.
	await item(3).getByRole('button', { name: 'First', exact: true }).click();
	await drag(page, item(3), item(1));
	await expect(item(1).getByLabel('Label')).toHaveValue('First');
	await expect(item(3).getByLabel('Label')).toBeHidden();
	await item(1).getByRole('button', { name: 'First', exact: true }).click();
	await expect(item(1).getByLabel('Label')).toBeHidden();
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

test('duplicates blocks and the items of a list', async ({ page }) => {
	await createPage(page, 'Copies', '/editor-copies');
	await addBlock(page, 'Hero', 'Original');
	await addBlock(page, 'Call to action', 'Last');
	await row(page, 'Hero').getByRole('button', { name: 'Original' }).click();

	const list = form(page, 'Hero').getByRole('group', { name: 'Buttons', exact: true });
	const item = (index: number) => list.getByRole('group', { name: `Buttons ${index}` });
	await list.getByRole('button', { name: 'Add to Buttons' }).click();
	await item(1).getByLabel('Label').fill('First');
	await list.getByRole('button', { name: 'Add to Buttons' }).click();
	await item(2).getByLabel('Label').fill('Second');

	await list.getByRole('button', { name: 'Duplicate Buttons 1' }).click();
	await expect(item(2).getByLabel('Label')).toBeFocused();
	await expect(item(2).getByLabel('Label')).toHaveValue('First');
	await item(2).getByLabel('Label').fill('Copy');
	await expect(list.getByRole('listitem')).toContainText(['First', 'Copy', 'Second']);

	await form(page, 'Hero').getByRole('button', { name: 'Duplicate Hero' }).click();
	await expect(page.getByText('Hero duplicated')).toBeVisible();
	await form(page, 'Hero').getByLabel('Title').fill('Changed');
	const order = blocks(page).getByRole('listitem');
	await expect(order).toContainText(['Original', 'Changed', 'Last']);

	// The buttons of a block stay in one row on phones.
	await page.setViewportSize({ width: 360, height: 800 });
	const top = async (name: string) =>
		(await form(page, 'Hero').getByRole('button', { name, exact: true }).boundingBox())?.y;
	expect(await top('Remove Hero')).toBe(await top('Share Hero'));
	await page.setViewportSize({ width: 1280, height: 720 });

	await save(page).click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await page.reload();
	await expect(order).toContainText(['Original', 'Changed', 'Last']);
});

test('shares, sets up, copies and detaches blocks from the list', async ({ page }) => {
	const list = blocks(page).getByRole('listitem');
	const settings = page.getByRole('dialog', { name: /Settings/ });
	await createPage(page, 'Menu', '/editor-menu');
	await addBlock(page, 'Hero', 'Top');
	await addBlock(page, 'Call to action', 'Bottom');

	// The menu opens to the right, unless there is no room, as on phones.
	const trigger = row(page, 'Hero').getByRole('button', { name: 'Actions for Hero' });
	const menu = page.getByRole('menu');
	await trigger.click();
	await expect(menu).toBeVisible();
	const left = async (locator: Locator) => (await locator.boundingBox())?.x ?? NaN;
	expect(await left(menu)).toBeCloseTo(await left(trigger), 0);
	await page.keyboard.press('Escape');
	await page.setViewportSize({ width: 360, height: 800 });
	await page.getByRole('button', { name: 'All blocks' }).click();
	await trigger.click();
	await expect(menu).toBeInViewport({ ratio: 1 });
	await page.keyboard.press('Escape');
	await page.setViewportSize({ width: 1280, height: 720 });

	// The actions are for the block of the menu, not for the one that is open.
	await choose(page, 'Hero', 'Settings');
	await expect(settings).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(settings).toBeHidden();
	await expect(form(page, 'Call to action')).toBeVisible();

	await choose(page, 'Hero', 'Duplicate');
	await expect(list).toContainText(['Top', 'Top', 'Bottom']);

	await choose(page, 'Call to action', 'Share');
	await page.getByRole('dialog').getByLabel('Name').fill('From the menu');
	await page
		.getByRole('dialog')
		.getByRole('button', { name: /^Share/ })
		.click();
	await expect(row(page, 'From the menu')).toContainText('Shared Call to action');
	await choose(page, 'From the menu', 'Detach');
	await expect(row(page, 'Call to action')).toContainText('Bottom');
});

test('edits numbers, dates, times, switches and a list with limits', async ({ page, request }) => {
	await createPage(page, 'Event', '/editor-event');
	await addBlock(page, 'Event', 'Meetup');
	const event = form(page, 'Event');
	const part = (group: string, name: string) =>
		event.getByRole('group', { name: group }).getByRole('spinbutton', { name });
	const list = event.getByRole('group', { name: 'Program', exact: true });
	const add = list.getByRole('button', { name: 'Add to Program' });

	// The date and the list are required, and the date comes first.
	await save(page).click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await publish(page).click();
	await expect(event.getByText('This field is required')).toBeVisible();
	await expect(event.getByText('Add at least 1 item')).toBeVisible();
	await expect(part('Date', 'year')).toBeFocused();

	await page.keyboard.type('20260531');
	await event.getByLabel('Takes place online').click();
	await event.getByLabel('Price in euros').fill('12.5');
	await add.click();
	await part('Time', 'hour').click();
	await page.keyboard.type('0930AM');
	await list.getByLabel('Title').fill('Welcome');
	await expect(event.getByRole('alert')).toHaveCount(0);

	await add.click();
	await add.click();
	await expect(list).toContainText('3 of 3');
	await expect(add).toBeDisabled();
	for (const name of ['Program 3', 'Program 2']) {
		await list.getByRole('button', { name: `Remove ${name}` }).click();
	}
	await expect(add).toBeEnabled();

	await save(page).click();
	await expect(save(page)).toBeDisabled();
	await publishPage(page);
	await expect(page.getByText('is live')).toBeVisible();
	const html = await (await request.get('/editor-event')).text();
	expect(html).toContain('May 31, 2026 · Online · €12.50');
	expect(html).toContain('datetime="09:30"');

	// Everything is still there, and an emptied field is saved as empty.
	await page.reload({ waitUntil: 'networkidle' });
	await expect(part('Date', 'year')).toHaveText('2026');
	await expect(event.getByLabel('Takes place online')).toBeChecked();
	await expect(save(page)).toBeDisabled();
	await event.getByLabel('Price in euros').fill('');
	await part('Date', 'day').press('Backspace');
	await part('Date', 'day').press('Backspace');
	await save(page).click();
	await expect(save(page)).toBeDisabled();
	await publish(page).click();
	await expect(event.getByText('This field is required')).toHaveCount(1);
	await expect(event.getByLabel('Price in euros')).toHaveValue('');
});

test.describe('in a Polish browser', () => {
	test.use({ locale: 'pl-PL' });

	test('dates still start with the year, and times have 24 hours', async ({ page }) => {
		await createPage(page, 'Polish', '/editor-polish');
		await addBlock(page, 'Event', 'Spotkanie');
		const event = form(page, 'Event');
		const parts = (name: string) => event.getByRole('group', { name }).getByRole('spinbutton');

		await parts('Date').first().click();
		await page.keyboard.type('20260531');
		await expect(parts('Date')).toHaveText(['2026', '05', '31']);

		await event.getByRole('button', { name: 'Add to Program' }).click();
		await parts('Time').first().click();
		await page.keyboard.type('1430');
		await expect(parts('Time')).toHaveText(['14', '30']);
		await expect(event.getByRole('group', { name: 'Program 1' })).toContainText('14:30');
	});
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
	const scroller = await blocks(page).getByRole('list').locator('..').boundingBox();
	if (!scroller) throw new Error('The list is not visible');
	await page.mouse.move(scroller.x + 20, scroller.y + scroller.height - 8, { steps: 8 });
	await expect(items.last()).toBeInViewport({ ratio: 1 });
	expect(await page.evaluate(() => window.scrollY)).toBe(0);
	await page.mouse.up();
	await expect(items).toContainText([...titles.slice(1), 'One']);

	await page.setViewportSize({ width: 390, height: 640 });
	await page.getByRole('button', { name: 'All blocks' }).click();
	await expect(addButton).toBeInViewport({ ratio: 1 });
	expect(await roomBelow()).toBe(24);

	// Too low for a list that is still useful, so the page scrolls.
	await page.setViewportSize({ width: 1280, height: 250 });
	await expect.poll(async () => (await blocks(page).boundingBox())?.height).toBe(256);
});

test('only the form scrolls if it is too long', async ({ page }) => {
	const article = form(page, 'Article');
	const body = article.getByRole('textbox', { name: 'Body' });
	const bold = article.getByRole('button', { name: 'Bold', exact: true });
	const buttons = ['Publish', 'Save', 'Settings', 'Delete'].map((name) =>
		page.getByRole('button', { name, exact: true })
	);
	const fixed = [
		...buttons,
		blocks(page).getByRole('button', { name: 'Add block' }),
		article.getByRole('button', { name: 'Remove Article' })
	];
	const pageScrolls = () =>
		page.evaluate(
			() => document.documentElement.scrollHeight > document.documentElement.clientHeight
		);
	const bottom = async (locator: Locator) => {
		const box = await locator.boundingBox();
		return (box?.y ?? 0) + (box?.height ?? 0);
	};

	await page.setViewportSize({ width: 1280, height: 1400 });
	await createPage(page, 'Long form', '/editor-long-form');
	await addBlock(page, 'Call to action', 'Short');
	// A short form isn't stretched.
	expect(await bottom(form(page, 'Call to action'))).toBeLessThan(1300);
	await page.setViewportSize({ width: 1280, height: 720 });
	expect(await pageScrolls()).toBe(false);

	await addBlock(page, 'Article', '');
	await body.click();
	for (let line = 0; line < 40; line += 1) await page.keyboard.press('Enter');
	await page.keyboard.type('The end');
	await expect(body.getByText('The end')).toBeInViewport();
	for (const item of [...fixed, bold]) await expect(item).toBeInViewport({ ratio: 1 });
	expect(await bottom(article)).toBe(720 - 24);
	// The toolbar of the text is at the very top of what scrolls.
	const remove = article.getByRole('button', { name: 'Remove Article' });
	const toolbarTop = (await article.getByRole('toolbar').boundingBox())?.y ?? 0;
	expect(toolbarTop - (await bottom(remove))).toBeLessThan(20);
	expect(await pageScrolls()).toBe(false);

	// The first mistake is above what is in view.
	const hero = form(page, 'Hero');
	await addBlock(page, 'Hero', '');
	await hero.getByRole('button', { name: 'Add to Buttons' }).click();
	await save(page).click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await hero.getByRole('group', { name: 'Link', exact: true }).last().scrollIntoViewIfNeeded();
	await expect(hero.getByLabel('Title')).not.toBeInViewport();
	await publish(page).click();
	await expect(hero.getByLabel('Title')).toBeFocused();
	await expect(hero.getByLabel('Title')).toBeInViewport({ ratio: 1 });
	await row(page, 'Article').getByRole('button', { name: 'The end' }).click();

	// Another form starts at its top.
	await body.getByText('The end').scrollIntoViewIfNeeded();
	await expect(article.getByLabel('Title')).not.toBeInViewport();
	await row(page, 'Call to action').getByRole('button', { name: 'Short' }).click();
	await row(page, 'Article').getByRole('button', { name: 'The end' }).click();
	await expect(article.getByLabel('Title')).toBeInViewport({ ratio: 1 });

	// The page scrolls if the window is too small for that, but the buttons stay.
	for (const [width, height] of [
		[1280, 460],
		[390, 780],
		[360, 640]
	] as const) {
		await page.setViewportSize({ width, height });
		await expect.poll(pageScrolls).toBe(true);
		await body.getByText('The end').scrollIntoViewIfNeeded();
		await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
		const tops = [];
		for (const button of buttons) {
			await expect(button).toBeInViewport({ ratio: 1 });
			tops.push((await button.boundingBox())?.y);
		}
		expect(new Set(tops).size).toBe(1);
		await expect(bold).toBeInViewport({ ratio: 1 });
		const toolbar = await article.getByRole('toolbar').boundingBox();
		expect(toolbar?.y).toBeGreaterThanOrEqual(await bottom(publish(page)));
	}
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
	await typeLink(form(page, 'Hero'), 'javascript:alert(1)');
	await expect(page.getByText('This field is required')).toBeHidden();

	// The mistakes are in another block, in a folded item.
	await form(page, 'Hero').getByRole('button', { name: 'Run', exact: true }).click();
	await addBlock(page, 'Call to action', 'Fine');
	await save(page).click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await expect(page.getByText('This field is required')).toBeHidden();

	// The server refuses it, too: the list doesn't know about the mistakes.
	const editor = page.url();
	await page.goto('/_/admin/pages?search=editor-wrong', { waitUntil: 'networkidle' });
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
	await expect(linkInput(form(page, 'Hero'))).toHaveValue('javascript:alert(1)');

	await form(page, 'Hero').getByLabel('Title').fill('Right');
	await linkInput(form(page, 'Hero')).fill('/about');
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
	await page.getByRole('button', { name: 'Settings', exact: true }).click();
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

	const locate = async (name: string) => {
		const box = await page.getByRole('button', { name, exact: true }).boundingBox();
		return { x: box?.x ?? NaN, y: box?.y ?? NaN };
	};
	const order = ['Save', 'Publish', 'Discard draft', 'Unpublish', 'SEO', 'Settings', 'Delete'];
	// Those that don't fit go to the next row.
	const positions = await Promise.all(order.toSpliced(5, 0, 'Duplicate').map(locate));
	expect(positions).toEqual(positions.toSorted((a, b) => a.y - b.y || a.x - b.x));

	// The others are still there on a small phone, in as many rows as they need.
	await page.setViewportSize({ width: 360, height: 800 });
	// The menu of the list has this one, too.
	await expect(visit).toBeHidden();
	for (const name of order) {
		await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
	}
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
	await expect(page).toHaveURL('/_/admin/pages');

	await page.getByRole('link', { name: '/editor-leaving' }).click();
	await expect(page.getByText('This page is empty')).toBeVisible();
	await back.click();
	await expect(page).toHaveURL('/_/admin/pages');
});

test('deletes a page, and leads back to the list', async ({ page, request }) => {
	await createPage(page, 'Short lived', '/editor-delete');
	await addBlock(page, 'Hero', 'Going away');
	await save(page).click();
	await expect(save(page)).toBeDisabled();
	await publishPage(page);
	await expect(page.getByText('is live')).toBeVisible();
	expect((await request.get('/editor-delete')).status()).toBe(200);

	// From a search, to see that the list is still the same afterwards.
	await page.goto('/_/admin/pages?search=editor-delete', { waitUntil: 'networkidle' });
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
	await skipRedirect(page);
	await expect(page).toHaveURL('/_/admin/pages?search=editor-delete');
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
