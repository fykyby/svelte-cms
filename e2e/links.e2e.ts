import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { linkInput } from './link.js';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const hero = (page: Page) => page.getByRole('region', { name: 'Hero', exact: true });
const field = (page: Page) => hero(page).getByRole('group', { name: 'Link', exact: true });
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name });

async function createPage(page: Page, title: string, path: string) {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await button(page, 'New page').click();
	await page.getByLabel('Title').fill(title);
	await page.getByLabel('Path').fill(path);
	await button(page, 'Create page').click();
	await expect(page.getByRole('heading', { name: `Page: ${path}`, level: 1 })).toBeVisible();
}

async function addHero(page: Page) {
	await button(page, 'Add block').click();
	await page.getByRole('option', { name: 'Hero', exact: true }).click();
	await hero(page).getByLabel('Title').fill('With a link');
	await hero(page).getByRole('button', { name: 'Add to Buttons' }).click();
	await hero(page).getByLabel('Label').fill('Follow me');
}

async function save(page: Page) {
	await button(page, 'Save').click();
	await expect(page.getByText('Draft saved').last()).toBeVisible();
	await expect(button(page, 'Save')).toBeDisabled();
}

async function publish(page: Page) {
	await button(page, 'Publish').click();
	await button(page, 'Publish page').click();
	await expect(page.getByText('is live').last()).toBeVisible();
	await expect(page.getByRole('alertdialog')).toBeHidden();
}

/** What visitors see, without the data for hydration, which has the text of links that aren't shown. */
async function read(request: APIRequestContext, path: string) {
	const html = await (await request.get(path)).text();
	return html.replace(/<script[\s\S]*?<\/script>/g, '');
}

/** What an action in the list of pages opens. */
async function act(page: Page, path: string, action: string) {
	await page.goto(`/_/admin/pages?search=${encodeURIComponent(path)}`, {
		waitUntil: 'networkidle'
	});
	await page.getByRole('button', { name: `Actions for ${path}`, exact: true }).click();
	await page.getByRole('menuitem', { name: action, exact: true }).click();
}

test('links to a page, wherever it moves', async ({ page, request }) => {
	const html = () => read(request, '/link-from');
	await createPage(page, 'Link target', '/link-target');
	await createPage(page, 'Link from', '/link-from');
	await addHero(page);

	await field(page).getByRole('button', { name: 'Choose page for Link' }).click();
	await dialog(page, 'Choose a page').getByRole('searchbox').fill('link-target');
	const rows = dialog(page, 'Choose a page').getByRole('listitem');
	await expect(rows).toHaveCount(1);
	await rows.getByRole('button').click();
	await expect(dialog(page, 'Choose a page')).toBeHidden();
	await expect(field(page)).toContainText('/link-target');
	await expect(field(page)).toContainText('Draft');
	await save(page);
	await publish(page);
	const editor = page.url();

	// The page isn't live yet, so visitors don't get a link to it.
	expect(await html()).toContain('With a link');
	expect(await html()).not.toContain('Follow me');
	await act(page, '/link-target', 'Publish');
	await button(page, 'Publish page').click();
	await expect(page.getByRole('row').filter({ hasText: 'Published' })).toBeVisible();
	expect(await html()).toMatch(/href="\/link-target"[^>]*>(<!--.*?-->)*Follow me/);

	await act(page, '/link-target', 'Settings');
	await page.getByLabel('Path').fill('/link-moved');
	await button(page, 'Save').click();
	await button(page, 'No redirect').click();
	await expect.poll(html).toContain('href="/link-moved"');
	await page.goto(editor, { waitUntil: 'networkidle' });
	await hero(page).getByRole('button', { name: 'Follow me', exact: true }).click();
	await expect(field(page)).toContainText('/link-moved');

	// An address can still be typed, once the page is removed.
	await field(page).getByRole('button', { name: 'Remove Link' }).click();
	await button(page, 'Remove link').click();
	await field(page).getByRole('button', { name: 'Enter address for Link' }).click();
	await expect(linkInput(field(page))).toBeFocused();
	await linkInput(field(page)).fill('https://example.com');
	await save(page);
	await publish(page);
	expect(await html()).toContain('href="https://example.com"');
});

test('links to an item of a collection', async ({ page, request }) => {
	await createPage(page, 'Link to a post', '/link-post');
	await addHero(page);
	await field(page).getByRole('button', { name: 'Choose page for Link' }).click();
	await dialog(page, 'Choose a page').getByRole('searchbox').fill('/posts/');
	await dialog(page, 'Choose a page').getByRole('button', { name: '/posts/[slug]' }).click();

	const items = dialog(page, 'Choose a post');
	await items.getByRole('button', { name: 'All pages' }).click();
	await dialog(page, 'Choose a page').getByRole('searchbox').fill('/posts/');
	await dialog(page, 'Choose a page').getByRole('button', { name: '/posts/[slug]' }).click();
	await items.getByRole('searchbox').fill('page sections');
	await expect(items.getByRole('listitem')).toHaveCount(1);
	await items.getByRole('listitem').getByRole('button').click();
	await expect(items).toBeHidden();
	await expect(field(page).getByRole('link')).toHaveText('Blocks are page sections');
	const path =
		(
			await field(page)
				.getByText(/^\/posts\//)
				.textContent()
		)?.trim() ?? '';
	await save(page);
	await publish(page);

	expect(await (await request.get('/link-post')).text()).toContain(`href="${path}"`);
	expect((await request.get(path)).status()).toBe(200);

	// Choosing another one asks first.
	await field(page).getByRole('button', { name: 'Edit Link' }).click();
	await dialog(page, 'Choose a page').getByRole('searchbox').fill('/about');
	await dialog(page, 'Choose a page').getByRole('button', { name: '/about' }).click();
	await button(page, 'Change link').click();
	await expect(dialog(page, 'Choose a page')).toBeHidden();
	await expect(field(page)).toContainText('/about');
});

test('links text to a page, and says so when the page is deleted', async ({ page, request }) => {
	const html = () => read(request, '/link-text');
	await createPage(page, 'Text target', '/link-text-target');
	await act(page, '/link-text-target', 'Publish');
	await button(page, 'Publish page').click();
	await expect(page.getByRole('row').filter({ hasText: 'Published' })).toBeVisible();

	await createPage(page, 'Link in text', '/link-text');
	await button(page, 'Add block').click();
	await page.getByRole('option', { name: 'Article', exact: true }).click();
	const body = page.getByRole('textbox', { name: 'Body' });
	await body.click();
	await page.keyboard.type('Read ');
	await page.keyboard.press('Control+k');
	await dialog(page, 'Add link').getByRole('button', { name: 'Choose page' }).click();
	await dialog(page, 'Choose a page').getByRole('searchbox').fill('link-text-target');
	await expect(dialog(page, 'Choose a page').getByRole('listitem')).toHaveCount(1);
	await dialog(page, 'Choose a page').getByRole('listitem').getByRole('button').click();
	// Its title is the text, unless there is one.
	await expect(dialog(page, 'Add link').getByLabel('Text')).toHaveValue('Text target');
	await button(page, 'Add link').last().click();
	await expect(page.getByRole('dialog')).toBeHidden();
	await expect(body).toBeFocused();
	await expect(body).toHaveText('Read Text target');

	// The dialog knows the page when the link is opened again.
	await page.keyboard.press('ArrowLeft');
	await page.keyboard.press('Control+k');
	await expect(dialog(page, 'Edit link')).toContainText('/link-text-target');
	// It only listens to the keyboard once it has the focus.
	await expect(dialog(page, 'Edit link').locator(':focus')).toHaveCount(1);
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toBeHidden();
	await save(page);
	await publish(page);
	expect(await html()).toContain('href="/link-text-target"');

	await act(page, '/link-text-target', 'Delete');
	await expect(page.getByRole('alertdialog')).toContainText(
		'The links to it in /link-text will stop working'
	);
	await button(page, 'Delete page').click();
	await expect(page.getByText('Page deleted')).toBeVisible();
	expect(await html()).not.toContain('link-text-target');
	expect(await html()).toContain('Text target');
});

test('links to a section of a page', async ({ page }) => {
	await createPage(page, 'Sections', '/link-anchor');
	await addHero(page);
	await field(page).getByRole('button', { name: 'Choose page for Link' }).click();
	await dialog(page, 'Choose a page').getByRole('searchbox').fill('link-anchor');
	await expect(dialog(page, 'Choose a page').getByRole('listitem')).toHaveCount(1);
	await dialog(page, 'Choose a page').getByRole('listitem').getByRole('button').click();
	const suffix = field(page).getByRole('textbox', { name: 'Link: end of the address' });
	await suffix.fill('our-team');

	await button(page, 'Add block').click();
	await page.getByRole('option', { name: 'Call to action', exact: true }).click();
	const cta = page.getByRole('region', { name: 'Call to action', exact: true });
	await cta.getByLabel('Title').fill('The team');
	await button(page, 'Settings of Call to action').click();
	await dialog(page, 'Settings of').getByLabel('Anchor').fill('our team');
	await button(page, 'Apply').click();
	await save(page);

	await button(page, 'Publish').click();
	await expect(page.getByText('This value is not allowed')).toBeVisible();
	await suffix.fill('#our-team');
	await expect(field(page)).toContainText('/link-anchor');
	await save(page);
	await publish(page);

	await page.setViewportSize({ width: 1000, height: 300 });
	await page.goto('/link-anchor', { waitUntil: 'networkidle' });
	const team = page.getByRole('heading', { name: 'The team' });
	await expect(team).not.toBeInViewport();
	await page.getByRole('link', { name: 'Follow me' }).click();
	await expect(page).toHaveURL('/link-anchor#our-team');
	await expect(team).toBeInViewport({ ratio: 1 });
	const header = await page.getByRole('banner').boundingBox();
	const top = (await page.locator('#our-team').boundingBox())?.y ?? 0;
	expect(top).toBeGreaterThanOrEqual((header?.y ?? 0) + (header?.height ?? 0) - 2);
});
