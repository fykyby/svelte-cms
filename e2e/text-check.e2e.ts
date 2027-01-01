import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const long = `We ${'quite '.repeat(30)}bake.`;

async function createPage(page: Page, title: string, path: string) {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await button(page, 'New page').click();
	await page.getByLabel('Title').fill(title);
	await page.getByLabel('Path').fill(path);
	await button(page, 'Create page').click();
	await expect(page.getByRole('heading', { name: `Page: ${path}`, level: 1 })).toBeVisible();
}

async function addHero(page: Page, title: string) {
	await button(page, 'Add block').click();
	await page.getByRole('option', { name: 'Hero', exact: true }).click();
	await region(page, 'Hero').getByLabel('Title').fill(title);
}

async function save(page: Page) {
	await button(page, 'Save').click();
	await expect(page.getByText('Unsaved changes')).toBeHidden();
}

const readSelection = (page: Page) =>
	page.evaluate(() => {
		const field = document.activeElement;
		if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return '';
		return field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0);
	});

test('checks the text of a page next to its form, and leads to passages', async ({ page }) => {
	await createPage(page, 'Our bakery', '/text-check');
	const panel = region(page, 'SEO');
	await button(page, 'SEO').click();
	// It is there for an empty page too.
	await expect(panel).toContainText('Say what people should find this page for');
	await panel.getByRole('button', { name: 'Close the SEO panel' }).click();
	await expect(panel).toBeHidden();

	await addHero(page, 'Cakes for a wedding');
	await region(page, 'Hero').getByLabel('Description').fill(long);
	await addHero(page, 'Another one');
	await button(page, 'SEO').click();
	await expect(panel).toContainText('Save your changes to check them too');
	await save(page);
	await expect(panel).toContainText('1 sentence with more than 25 words');
	await expect(panel).not.toContainText('Save your changes');

	// The second hero is open, and the sentence is in the first.
	await expect(region(page, 'Hero').getByLabel('Title')).toHaveValue('Another one');
	const passage = panel.getByRole('button', { name: /^We quite/ });
	await passage.click();
	await expect(passage).toHaveAttribute('aria-pressed', 'true');
	await expect(region(page, 'Hero').getByLabel('Title')).toHaveValue('Cakes for a wedding');
	await expect.poll(() => readSelection(page)).toBe(long);

	await panel.getByRole('button', { name: 'Add', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'Search Phrases' });
	await dialog.getByLabel('Main phrase').fill('wedding cakes');
	await dialog.getByLabel('More phrases').fill('rye bread');
	await dialog.getByLabel('More phrases').press('Enter');
	await dialog.getByRole('combobox').last().click();
	await page.getByRole('option', { name: 'Buy, book or sign up' }).click();
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog).toBeHidden();
	const places = panel.getByRole('list', { name: 'Where the main phrase is' });
	await expect(places).toContainText('In the headings');
	await expect(places).toContainText('Not in the title');
	await expect(panel).toContainText('Not used yet: “rye bread”');
	await expect(panel).toContainText('Only 38 words.');
	await expect(panel).toContainText('People want to: Buy, book or sign up');
	// Nobody can find a draft there.
	await expect(panel.getByRole('heading', { name: 'In Google' })).toBeHidden();

	// It follows what is saved, and also the settings.
	await region(page, 'Hero').getByLabel('Description').fill('Rye bread too.');
	await save(page);
	await expect(panel).toContainText('Nothing to improve.');
	await expect(panel).not.toContainText('Not used yet');
	await button(page, 'Settings').click();
	await page.getByRole('dialog').getByLabel('Title').fill('Wedding cakes');
	await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
	await expect(places).toContainText('In the title');

	expect(await (await page.request.get('/_/preview/text-check')).text()).not.toContain('rye bread');
	await page.goto('/_/preview/text-check', { waitUntil: 'networkidle' });
	await expect(button(page, 'Check text')).toBeHidden();
});

test('takes the place of the form on phones, until a passage is chosen', async ({ page }) => {
	await createPage(page, 'On a phone', '/text-check-phone');
	await addHero(page, 'Small');
	await region(page, 'Hero').getByLabel('Description').fill(long);
	await save(page);
	await page.setViewportSize({ width: 390, height: 800 });
	await button(page, 'SEO').click();
	const panel = region(page, 'SEO');
	await expect(region(page, 'Hero')).toBeHidden();
	await panel.getByRole('button', { name: /^We quite/ }).click();
	await expect(panel).toBeHidden();
	await expect.poll(() => readSelection(page)).toBe(long);
});

test('marks passages in the rich text of an item', async ({ page }) => {
	await page.goto('/_/admin/collections/posts', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: /^New / }).click();
	await page.getByRole('dialog').getByRole('textbox').first().fill('Text check post');
	await page
		.getByRole('dialog')
		.getByRole('button', { name: /^Create/ })
		.click();
	await expect(page.getByRole('heading', { name: 'Post: Text check post' })).toBeVisible();
	const text = page.getByRole('textbox', { name: 'Body' });
	await text.click();
	await page.keyboard.type(long);
	await save(page);
	await button(page, 'SEO').click();
	const panel = region(page, 'SEO');
	await panel
		.getByRole('button', { name: /^We quite/ })
		.first()
		.click();
	await expect
		.poll(() => page.evaluate(() => CSS.highlights.get('cms-passage')?.size ?? 0))
		.toBe(1);
	await panel.getByRole('button', { name: 'Close the SEO panel' }).click();
	expect(await page.evaluate(() => CSS.highlights.has('cms-passage'))).toBe(false);
});

test('unfolds the item of a list that has a passage', async ({ page }) => {
	await createPage(page, 'With cards', '/text-check-cards');
	await button(page, 'Add block').click();
	await page.getByRole('option', { name: 'Cards', exact: true }).click();
	const cards = region(page, 'Cards');
	await cards.getByRole('button', { name: /^Add to/ }).click();
	const card = cards.getByRole('group', { name: /1$/ });
	await card.getByLabel('Title').fill('First card');
	await card.getByLabel('Description').fill(long);
	await card.getByRole('button', { name: 'First card' }).click();
	await expect(card.getByLabel('Description')).toBeHidden();
	await save(page);
	await button(page, 'SEO').click();
	await region(page, 'SEO')
		.getByRole('button', { name: /^We quite/ })
		.click();
	await expect(card.getByLabel('Description')).toBeVisible();
	await expect.poll(() => readSelection(page)).toBe(long);
});
