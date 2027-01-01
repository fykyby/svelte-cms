import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

// Uses the showcase's lessons, at `/lessons/[topic.section]/[topic]/[slug]`. The first topic is only
// changed by one test, and the second one by another.

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog');

async function open(request: APIRequestContext, path: string) {
	const response = await request.get(path, { maxRedirects: 0 });
	return [response.status(), response.headers().location];
}

async function openItem(page: Page, collection: string, title: string) {
	await page.goto(`/_/admin/collections/${collection}`, { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: title, exact: true }).click();
	await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
}

test('shows an item below those that it points to', async ({ page, request }) => {
	await page.goto('/lessons/basics/writing/first-page', { waitUntil: 'networkidle' });
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Make your first page');

	const address = '/lessons/basics/writing/first-page';
	expect(await open(request, '/lessons/basics/other/first-page')).toEqual([302, address]);
	expect(await open(request, '/lessons/other/writing/first-page')).toEqual([302, address]);
	expect((await open(request, '/lessons/basics/writing/missing'))[0]).toBe(404);
	expect((await open(request, '/lessons/writing/first-page'))[0]).toBe(404);
	expect((await open(request, `${address}?page=999`))[0]).toBe(200);
});

test('moves an item when what it points to changes', async ({ page, request }) => {
	await openItem(page, 'topics', 'Structure of a site');
	// The dialog that changes it has one too.
	const form = page.getByRole('region', { name: 'Topic', exact: true });
	const slug = form.getByRole('textbox', { name: 'Slug', exact: true });
	await expect(slug).toHaveValue('structure');
	await expect(slug).not.toBeEditable();
	await button(page, 'Edit slug').click();
	await dialog(page).getByLabel('Slug').fill('site-structure');
	await dialog(page).getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('Slug changed')).toBeVisible();
	await expect(slug).toHaveValue('site-structure');

	const address = '/lessons/advanced/site-structure/nesting';
	expect(await open(request, address)).toEqual([200, undefined]);
	expect(await open(request, '/lessons/advanced/structure/nesting')).toEqual([302, address]);

	// Without a live topic, there is no address.
	await button(page, 'Unpublish').click();
	await button(page, 'Unpublish item').click();
	await expect(page.getByText('is no longer live')).toBeVisible();
	expect((await open(request, address))[0]).toBe(404);
	await openItem(page, 'lessons', 'Nest your pages');
	await expect(page.getByText("Visitors can't open this lesson")).toBeVisible();
	await expect(page.getByRole('link', { name: 'Visit page' })).toBeHidden();
});

test('explains which relations can be in a path', async ({ page }) => {
	await page.goto(`/_/admin/pages?search=${encodeURIComponent('/lessons')}`, {
		waitUntil: 'networkidle'
	});
	await page.getByRole('link', { name: '/lessons/[topic.section]/[topic]/[slug]' }).click();
	await button(page, 'Settings').click();
	await expect(dialog(page)).toContainText('[topic], [topic.section]');
	await dialog(page).getByLabel('Path').fill('/lessons/[body]/[slug]');
	await dialog(page).getByRole('button', { name: 'Save' }).click();
	await expect(dialog(page)).toContainText("[body] can't be part of this path");
	await dialog(page).getByLabel('Path').fill('/lessons/[slug]/[slug]');
	await dialog(page).getByRole('button', { name: 'Save' }).click();
	await expect(dialog(page)).toContainText('Only the last part can be [slug]');
});

test('fills a list with the lessons of a section', async ({ page, request }) => {
	const cards = page.getByRole('group', { name: 'Cards', exact: true });
	const filter = cards.getByRole('group', { name: 'Filter 1' });
	const choose = async (name: string, option: string) => {
		await filter.getByRole('combobox', { name, exact: true }).click();
		await page.getByRole('option', { name: option, exact: true }).click();
	};
	const publish = async () => {
		await button(page, 'Save').click();
		await expect(page.getByText('Draft saved').last()).toBeVisible();
		await expect(page.getByText('Unsaved changes')).toBeHidden();
		await button(page, 'Publish').click();
		await button(page, 'Publish page').click();
		await expect(page.getByRole('alertdialog')).toBeHidden();
		return (await request.get('/basic-lessons')).text();
	};

	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await button(page, 'New page').click();
	await dialog(page).getByLabel('Title').fill('Basic lessons');
	await dialog(page).getByLabel('Path').fill('/basic-lessons');
	await button(page, 'Create page').click();
	await expect(page.getByRole('heading', { name: 'Page: /basic-lessons' })).toBeVisible();
	await button(page, 'Add block').click();
	await page.getByRole('option', { name: 'Cards', exact: true }).click();
	await button(page, 'Connect Cards').click();
	await page.getByRole('menuitem', { name: 'Lessons' }).click();

	await button(page, 'Add to Filters').click();
	await choose('Field', 'Topic: Section');
	await filter.getByRole('button', { name: 'Choose Value', exact: true }).click();
	await dialog(page).getByRole('listitem').getByRole('button', { name: 'Basics' }).click();
	await expect(dialog(page)).toBeHidden();
	expect(await publish()).toContain('Make your first page');
	expect(await (await request.get('/basic-lessons')).text()).not.toContain('Nest your pages');

	await page.reload({ waitUntil: 'networkidle' });
	await expect(filter).toContainText('Topic: Section is Basics');
	await filter.getByText('Topic: Section is Basics').click();
	await choose('Condition', 'Is not');
	const others = await publish();
	expect(others).toContain('Nest your pages');
	expect(others).not.toContain('Make your first page');
});
