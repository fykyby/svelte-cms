import { expect, test, type Locator, type Page } from '@playwright/test';

// Previews show the drafts of the whole site, so the tests look only for what they added themselves.

const bar = (page: Page) => page.getByRole('region', { name: 'Preview', exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const form = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

async function createPage(page: Page, title: string, path: string) {
	await page.goto('/_/admin', { waitUntil: 'networkidle' });
	await button(page, 'New page').click();
	await page.getByLabel('Title').fill(title);
	await page.getByLabel('Path').fill(path);
	await button(page, 'Create page').click();
	await expect(page.getByRole('heading', { name: `Page: ${path}`, level: 1 })).toBeVisible();
}

async function addHero(page: Page, title: string) {
	await button(page, 'Add block').click();
	await page.getByRole('option', { name: 'Hero', exact: true }).click();
	await form(page, 'Hero').getByLabel('Title').fill(title);
}

/** Opens the preview in its new tab. */
async function preview(page: Page) {
	const opened = page.waitForEvent('popup');
	await page.getByRole('link', { name: 'Preview', exact: true }).click();
	const tab = await opened;
	await tab.waitForLoadState('networkidle');
	return tab;
}

/** The button when there is nothing to open, and why. */
async function expectNoPreview(page: Page, problem: string) {
	const disabled = button(page, 'Preview');
	await expect(disabled).toBeDisabled();
	await expect(disabled).toHaveAccessibleDescription(problem);
}

async function createItem(page: Page, collection: string, title: string) {
	await page.goto(`/_/admin/collections/${collection}`, { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: /^New / }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('textbox').first().fill(title);
	await dialog.getByRole('button', { name: /^Create/ }).click();
	await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
}

async function save(page: Page) {
	await button(page, 'Save').click();
	// The button is also disabled while it is still saving.
	await expect(page.getByText('Unsaved changes')).toBeHidden();
}

test('shows drafts to editors only', async ({ page, request, browser }) => {
	await createPage(page, 'Secret plan', '/preview-secret');
	await addHero(page, 'Not for visitors yet');
	await save(page);

	const response = await request.get('/_/preview/preview-secret');
	expect(response.status()).toBe(200);
	expect(response.headers()['cache-control']).toBe('private, no-store');
	expect(response.headers()['x-robots-tag']).toBe('noindex');
	const html = await response.text();
	expect(html).toContain('<title>Secret plan - ');
	expect(html).toContain('Not for visitors yet');
	expect((await request.get('/preview-secret')).status()).toBe(404);

	const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
	const refused = await visitor.request.get('/_/preview/preview-secret', { maxRedirects: 0 });
	expect(refused.status()).toBe(303);
	expect(refused.headers().location).toBe('/_/admin/login');
	expect(await refused.text()).not.toContain('Not for visitors yet');

	// Also not by moving there inside the app, which calls the query itself.
	const other = await visitor.newPage();
	const answers: string[] = [];
	other.on('response', async (response) => {
		if (response.url().includes('/remote/')) answers.push(await response.text().catch(() => ''));
	});
	await other.goto('/', { waitUntil: 'networkidle' });
	await other.evaluate(() => {
		const link = document.createElement('a');
		link.href = '/_/preview/preview-secret';
		link.textContent = 'To the preview';
		document.querySelector('main')?.prepend(link);
	});
	await other.getByRole('link', { name: 'To the preview' }).click();
	await expect(other).toHaveURL('/_/admin/login');
	expect(answers.join()).not.toContain('Not for visitors yet');
	await visitor.close();
});

test('stays in the preview when a link is followed', async ({ page }) => {
	const errors: Error[] = [];
	page.on('pageerror', (error) => errors.push(error));

	await page.goto('/_/preview', { waitUntil: 'networkidle' });
	await page.evaluate(() => document.body.setAttribute('data-same-document', ''));
	await page.getByRole('link', { name: 'About this page' }).click();
	await expect(page).toHaveURL('/_/preview/about');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('About the showcase');
	await page.getByRole('link', { name: 'Back home' }).click();
	await expect(page).toHaveURL('/_/preview');
	await page.goBack();
	await expect(page).toHaveURL('/_/preview/about');

	// The choices of a list are links to the same page.
	await page.getByRole('banner').getByRole('link', { name: 'Posts' }).click();
	await expect(page).toHaveURL('/_/preview/posts');
	await page.getByPlaceholder(/search/i).fill('write it once');
	await expect(page).toHaveURL('/_/preview/posts?search=write+it+once');
	await page.getByRole('link', { name: 'Write it once' }).click();
	await expect(page).toHaveURL('/_/preview/posts/shared-blocks');

	const opened = page.context().waitForEvent('page');
	await page
		.getByRole('banner')
		.getByRole('link', { name: 'About' })
		.click({ modifiers: ['ControlOrMeta'] });
	await expect(await opened).toHaveURL('/_/preview/about');

	await expect(page.locator('body')).toHaveAttribute('data-same-document');
	expect(errors).toEqual([]);
});

test('leads to the editors, and says when there is nothing', async ({ page }) => {
	await page.goto('/_/preview/posts/media', { waitUntil: 'networkidle' });
	await expect(bar(page)).toContainText('Includes all saved drafts');
	await bar(page).getByRole('link', { name: 'Edit post' }).click();
	await expect(
		page.getByRole('heading', { name: 'Post: Images in every size', level: 1 })
	).toBeVisible();

	await page.goto('/_/preview/posts/media', { waitUntil: 'networkidle' });
	await bar(page).getByRole('link', { name: 'Edit page' }).click();
	await expect(page.getByRole('heading', { name: 'Page: /posts/[slug]', level: 1 })).toBeVisible();

	const missing = await page.goto('/_/preview/preview-nothing', { waitUntil: 'networkidle' });
	expect(missing?.status()).toBe(404);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nothing to preview');
	await bar(page).getByRole('button', { name: 'Hide the preview bar' }).click();
	await expect(bar(page)).toBeHidden();
});

test('opens the draft of a page once it is saved', async ({ page }) => {
	await createPage(page, 'Previewed', '/preview-page');
	await addHero(page, 'Seen in the preview');
	await expectNoPreview(page, 'Save your changes to preview them');
	await save(page);

	const tab = await preview(page);
	await expect(tab).toHaveURL('/_/preview/preview-page');
	await expect(tab.getByRole('heading', { level: 1 })).toHaveText('Seen in the preview');
	await expect(bar(tab).getByRole('button', { name: /^Show another/ })).toBeHidden();
	await tab.close();

	// A new path works at once, and so does its preview.
	await button(page, 'Settings').click();
	await page.getByRole('dialog').getByLabel('Path').fill('/preview-moved');
	await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('link', { name: 'Preview', exact: true })).toHaveAttribute(
		'href',
		'/_/preview/preview-moved'
	);
});

test('opens the draft of an item, and shows another one from the bar', async ({ page }) => {
	await createItem(page, 'posts', 'Previewed post');
	const tab = await preview(page);
	await expect(tab).toHaveURL('/_/preview/posts/previewed-post');
	await expect(tab).toHaveTitle(/^Previewed post/);

	await bar(tab).getByRole('button', { name: 'Show another post' }).click();
	const dialog = tab.getByRole('dialog');
	await dialog.getByRole('searchbox').or(dialog.getByRole('textbox')).fill('old links');
	await dialog
		.getByRole('listitem')
		.getByRole('button', { name: 'Old links keep working' })
		.click();
	await expect(tab).toHaveURL('/_/preview/posts/redirects');
	await expect(tab).toHaveTitle(/^Old links keep working/);
	await expect(bar(tab).getByRole('link', { name: 'Edit post' })).toBeVisible();
	await expect(dialog).toBeHidden();
	await tab.close();

	// The page of the collection has no address of its own, so it opens with one of the posts.
	await page.goto(`/_/admin?search=${encodeURIComponent('/posts/[')}`, {
		waitUntil: 'networkidle'
	});
	await page.getByRole('link', { name: '/posts/[slug]' }).click();
	const postPage = await preview(page);
	await expect(postPage).toHaveURL(/\/_\/preview\/posts\/./);
	await expect(bar(postPage).getByRole('button', { name: 'Show another post' })).toBeVisible();
});

test('says why an item has no preview', async ({ page }) => {
	await createItem(page, 'tags', 'Unseen tag');
	await expectNoPreview(page, 'There is no page to show the items of this collection');
	await createItem(page, 'lessons', 'Lost lesson');
	await expectNoPreview(page, 'Its address needs items that it does not point to yet');

	await page.goto('/_/preview/lessons/basics/writing/first-page', { waitUntil: 'networkidle' });
	await bar(page).getByRole('button', { name: 'Show another lesson' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Lost lesson' }).click();
	await expect(bar(page)).toContainText("The lesson can't be shown. Its address needs items");
	await expect(page).toHaveURL('/_/preview/lessons/basics/writing/first-page');
});

test('opens a page that has a shared block', async ({ page }) => {
	const name = 'Previewed banner';
	await createPage(page, 'With a shared block', '/preview-shared');
	await addHero(page, 'Shared text');
	await button(page, 'Share Hero').click();
	await page.getByRole('dialog').getByLabel('Name').fill(name);
	await page.getByRole('dialog').getByRole('button', { name: 'Share block' }).click();
	const edit = form(page, name).getByRole('link', { name: 'Edit shared block' });
	const editor = (await edit.getAttribute('href')) ?? '';

	// The page isn't saved with it yet.
	const other = await page.context().newPage();
	await other.goto(editor, { waitUntil: 'networkidle' });
	await expectNoPreview(other, 'No page has this block yet');
	await save(page);
	await other.reload({ waitUntil: 'networkidle' });
	await other.getByLabel('Title').fill('Changed shared text');
	await save(other);

	const tab = await preview(other);
	await expect(tab).toHaveURL('/_/preview/preview-shared');
	await expect(tab.getByRole('heading', { level: 1 })).toHaveText('Changed shared text');
});

test('checks the text of a page, and marks passages', async ({ page }) => {
	await createPage(page, 'Our bakery', '/preview-text');
	await addHero(page, 'Cakes for a wedding');
	const long = `We ${'quite '.repeat(30)}bake.`;
	await form(page, 'Hero').getByLabel('Description').fill(long);
	await save(page);
	const tab = await preview(page);
	const panel = tab.getByRole('region', { name: 'Text check' });
	const countMarked = (name: string) =>
		tab.evaluate((name) => CSS.highlights.get(name)?.size ?? 0, name);

	await expect(panel).toBeHidden();
	await button(tab, 'Check text').click();
	await expect(panel).toContainText('1 sentence with more than 25 words');
	expect(await countMarked('cms-passage')).toBe(1);
	// Only what is below the title scrolls.
	const scrolls = await panel.evaluate((element) => element.scrollHeight > element.clientHeight);
	expect(scrolls).toBe(false);
	const passage = panel.getByRole('button', { name: /^We quite/ });
	await passage.click();
	await expect(passage).toHaveAttribute('aria-pressed', 'true');
	await expect.poll(() => countMarked('cms-chosen-passage')).toBe(1);

	await panel.getByRole('button', { name: 'Add', exact: true }).click();
	const dialog = tab.getByRole('dialog', { name: 'Search phrases' });
	await dialog.getByLabel('Main phrase').fill('wedding cakes');
	await dialog.getByLabel('More phrases').fill('rye bread');
	await dialog.getByLabel('More phrases').press('Enter');
	await dialog.getByRole('combobox').last().click();
	await tab.getByRole('option', { name: 'Buy, book or sign up' }).click();
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog).toBeHidden();
	const places = panel.getByRole('list', { name: 'Where the main phrase is' });
	await expect(places).toContainText('In the headings');
	await expect(places).toContainText('Not in the title');
	await expect(panel).toContainText('Not used yet: “rye bread”');
	await expect(panel).toContainText('Only 36 words.');
	await expect(panel).toContainText('People want to: Buy, book or sign up');

	// On phones, the check covers the lower part of the window, but not the passage.
	await tab.setViewportSize({ width: 390, height: 800 });
	await passage.click();
	const text = await tab.getByText(long).first().boundingBox();
	const covered = await panel.boundingBox();
	expect((text?.y ?? 0) + 40).toBeLessThan(covered?.y ?? 0);
	await tab.setViewportSize({ width: 1280, height: 720 });

	// It follows what is saved in the editor.
	await form(page, 'Hero').getByLabel('Description').fill('Rye bread too.');
	await save(page);
	await expect(panel).toContainText('Nothing to improve.', { timeout: 10_000 });
	await expect(panel).not.toContainText('Not used yet');
	expect(await countMarked('cms-passage')).toBe(0);

	await panel.getByRole('button', { name: 'Close the text check' }).click();
	await expect(panel).toBeHidden();
	await tab.reload({ waitUntil: 'networkidle' });
	await button(tab, 'Check text').click();
	await expect(panel).toContainText('wedding cakes');
	expect(await (await page.request.get('/_/preview/preview-text')).text()).not.toContain(
		'wedding cakes'
	);
});

test('opens previews from the menus in the lists', async ({ page }) => {
	const openMenu = async (path: string, search: string, name: string) => {
		await page.goto(`${path}?search=${encodeURIComponent(search)}`, { waitUntil: 'networkidle' });
		await button(page, `Actions for ${name}`).click();
		return page.getByRole('menuitem', { name: /^Preview/ });
	};
	const open = async (item: Locator) => {
		await expect(item).toHaveAttribute('href', /./);
		const opened = page.waitForEvent('popup');
		await item.click();
		return opened;
	};

	await createPage(page, 'From the menu', '/preview-menu');
	const tab = await open(await openMenu('/_/admin', '/preview-menu', '/preview-menu'));
	await expect(tab).toHaveURL('/_/preview/preview-menu');
	await expect(tab).toHaveTitle(/^From the menu/);
	await expect(page.getByRole('menu')).toBeHidden();
	await tab.close();

	const collectionPage = await openMenu('/_/admin', '/posts/[', '/posts/[slug]');
	await expect(collectionPage).toHaveAttribute('href', /^\/_\/preview\/posts\/./);

	const posts = '/_/admin/collections/posts';
	const post = await openMenu(posts, 'Drafts stay private', 'Drafts stay private');
	await expect(post).toHaveAttribute('href', '/_/preview/posts/drafts');

	await createItem(page, 'tags', 'Tag without a page');
	const tag = await openMenu(
		'/_/admin/collections/tags',
		'Tag without a page',
		'Tag without a page'
	);
	await expect(tag).toContainText('There is no page to show the items of this collection');
	await expect(tag).toHaveAttribute('aria-disabled', 'true');
	await expect(tag).not.toHaveAttribute('href');

	const name = 'Unused notice';
	await page.goto('/_/admin/shared-blocks', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: /^New/ }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByLabel('Name').fill(name);
	await dialog.getByRole('combobox').click();
	await page.getByRole('option', { name: 'Hero', exact: true }).click();
	await dialog.getByRole('button', { name: /^Create/ }).click();
	await expect(page.getByRole('heading', { name: `Shared block: ${name}` })).toBeVisible();
	const shared = await openMenu('/_/admin/shared-blocks', name, name);
	await expect(shared).toContainText('No page has this block yet');
});

test('keeps the buttons of the page editor in one row on phones', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 780 });
	await page.goto('/_/admin?search=%2Fabout', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: '/about', exact: true }).click();

	const first = await button(page, 'Publish').boundingBox();
	const last = await button(page, 'Delete').boundingBox();
	expect(first).not.toBeNull();
	expect(last?.y).toBe(first?.y);
});

test('stays in the preview when a link is followed before a search is done', async ({ page }) => {
	await page.goto('/_/preview/posts', { waitUntil: 'networkidle' });
	await page.route(/\/remote\//, async (route) => {
		await new Promise((done) => setTimeout(done, 1000));
		await route.continue();
	});
	const asked = page.waitForRequest(/\/remote\//);
	await page.getByPlaceholder(/search/i).fill('write');
	await asked;
	await page.getByRole('banner').getByRole('link', { name: 'About' }).click();
	await expect(page).toHaveURL('/_/preview/about');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('About the showcase');
});

test('shows what is saved without loading the page again', async ({ page }) => {
	await createPage(page, 'Followed', '/preview-followed');
	await addHero(page, 'Before');
	await save(page);
	const tab = await preview(page);
	await expect(tab.getByRole('heading', { name: 'Before' })).toBeVisible();
	await tab.evaluate(() => document.body.setAttribute('data-kept', ''));

	await form(page, 'Hero').getByLabel('Title').fill('After');
	await save(page);
	await expect(tab.getByRole('heading', { name: 'After' })).toBeVisible({ timeout: 10_000 });
	await expect(tab.locator('body[data-kept]')).toBeAttached();
});
