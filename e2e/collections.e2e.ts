import { expect, test, type Locator, type Page } from '@playwright/test';
import sharp from 'sharp';
import { skipRedirect } from './redirect.js';

// Uses the showcase's posts, and the page that shows them. New posts get an old date, so that they
// stay off the first page of the list, which another test looks at.

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog');

async function createPost(page: Page, title: string) {
	await page.goto('/_/admin/collections/posts', { waitUntil: 'networkidle' });
	await button(page, 'New post').click();
	await dialog(page).getByLabel('Title').fill(title);
	await button(page, 'Create post').click();
	await expect(page.getByRole('heading', { name: `Post: ${title}`, level: 1 })).toBeVisible();
}

async function fillPost(page: Page, text: string) {
	await page.getByRole('spinbutton', { name: /year/i }).click();
	await page.keyboard.type('20010101');
	await page.getByRole('textbox', { name: 'Body' }).click();
	await page.keyboard.type(text);
}

/** Chooses the item that a relation points to. */
async function chooseItem(page: Page, within: Locator | Page, label: string, item: string) {
	await within.getByRole('button', { name: `Choose ${label}`, exact: true }).click();
	await dialog(page).getByRole('searchbox').fill(item);
	const items = dialog(page).getByRole('listitem');
	await expect(items).toHaveCount(1);
	await items.getByRole('button', { name: item }).click();
	await expect(dialog(page)).toBeHidden();
	await expect(within.getByRole('link', { name: item, exact: true })).toBeVisible();
}

async function save(page: Page) {
	await button(page, 'Save').click();
	await expect(page.getByText('Draft saved').last()).toBeVisible();
	// The message can be from an earlier save, and the button is also disabled during one.
	await expect(page.getByText('Unsaved changes')).toBeHidden();
}

async function publish(page: Page) {
	await button(page, 'Publish').click();
	await button(page, 'Publish item').click();
	// The message about the item before it can still be there.
	await expect(page.getByText('is live').first()).toBeVisible();
	await expect(page.getByRole('alertdialog')).toBeHidden();
}

test('goes from the collections to an item', async ({ page }) => {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: 'Collections' }).click();
	await expect(page.getByRole('heading', { name: 'Collections', level: 1 })).toBeVisible();
	const row = page.getByRole('row').filter({ hasText: '/posts/[slug]' });
	await row.getByRole('link', { name: 'Posts' }).click();

	await page.getByLabel('Search Posts').fill('page sections');
	await expect(page).toHaveURL(/search=/);
	await expect(page.locator('tbody tr')).toHaveCount(1);
	await page.getByRole('link', { name: 'Blocks are page sections' }).click();
	await expect(page.getByLabel('Title')).toHaveValue('Blocks are page sections');

	await page.getByRole('link', { name: 'Back to Posts' }).click();
	await expect(page).toHaveURL('/_/admin/collections/posts?search=page%20sections');
});

test('duplicates a post', async ({ page }) => {
	await createPost(page, 'Copied post');
	await fillPost(page, 'Copied text');
	await expect(button(page, 'Duplicate')).toBeDisabled();
	await save(page);

	await button(page, 'Duplicate').click();
	await expect(dialog(page).getByLabel('Title')).toHaveValue('Copied post (copy)');
	await expect(dialog(page).getByLabel('Slug')).toHaveValue('copied-post-copy');
	await dialog(page).getByLabel('Title').fill('Another copied post');
	await expect(dialog(page).getByLabel('Slug')).toHaveValue('another-copied-post');
	await button(page, 'Duplicate post').click();

	await expect(page.getByRole('heading', { name: 'Post: Another copied post' })).toBeVisible();
	await expect(page.getByRole('textbox', { name: 'Body' })).toContainText('Copied text');

	await page.goto('/_/admin/collections/posts?search=copied-post', { waitUntil: 'networkidle' });
	await expect(page.locator('tbody tr')).toHaveCount(2);
	await button(page, 'Actions for Copied post').click();
	await page.getByRole('menuitem', { name: 'Duplicate' }).click();
	await button(page, 'Duplicate post').click();
	await expect(page.getByRole('heading', { name: 'Post: Copied post (copy)' })).toBeVisible();
});

test('publishes a post on a page of its own', async ({ page, request }) => {
	const open = async (path: string) => {
		const response = await request.get(path, { maxRedirects: 0 });
		return { status: response.status(), html: await response.text(), headers: response.headers() };
	};

	await createPost(page, 'Zażółć my post');
	await button(page, 'Publish').click();
	await expect(page.getByText('This field is required').first()).toBeVisible();
	await fillPost(page, 'First version');
	await save(page);
	expect((await open('/posts/zazolc-my-post')).status).toBe(404);

	await publish(page);
	const live = await open('/posts/zazolc-my-post');
	expect(live.status).toBe(200);
	expect(live.html).toContain('<title>Zażółć my post - Svelte CMS</title>');
	expect(live.html).toContain('First version');

	await page.getByLabel('Excerpt').fill('Only in the draft');
	await save(page);
	expect((await open('/posts/zazolc-my-post')).html).not.toContain('Only in the draft');

	await button(page, 'Edit slug').click();
	await dialog(page).getByLabel('Slug').fill('blocks');
	await dialog(page).getByRole('button', { name: 'Save' }).click();
	await expect(dialog(page)).toContainText('There is already an item at "blocks"');
	await dialog(page).getByLabel('Slug').fill('renamed-post');
	await dialog(page).getByRole('button', { name: 'Save' }).click();
	await button(page, 'Create redirect').click();
	await expect(page.getByText('Redirect created')).toBeVisible();
	expect((await open('/posts/renamed-post')).status).toBe(200);
	const old = await open('/posts/zazolc-my-post');
	expect([old.status, old.headers.location]).toEqual([301, '/posts/renamed-post']);

	await button(page, 'Unpublish').click();
	await button(page, 'Unpublish item').click();
	await expect(page.getByText('is no longer live')).toBeVisible();
	expect((await open('/posts/renamed-post')).status).toBe(404);
	await skipRedirect(page);

	await expect(page.getByRole('alertdialog')).toBeHidden();
	await button(page, 'Delete').click();
	await button(page, 'Delete item').click();
	await expect(page).toHaveURL('/_/admin/collections/posts');
	await expect(page.getByRole('link', { name: 'Zażółć my post' })).toBeHidden();
});

test('lists posts on several pages', async ({ page, request }) => {
	const errors: Error[] = [];
	page.on('pageerror', (error) => errors.push(error));
	const posts = page.locator('main article');

	await page.goto('/posts', { waitUntil: 'networkidle' });
	await expect(posts).toHaveCount(6);
	await expect(posts.first()).toContainText('One page for every post');
	await expect(posts.filter({ hasText: 'Blocks are page sections' })).toHaveCount(0);

	await page.getByRole('navigation', { name: 'Pagination' }).getByLabel(/next/i).click();
	await expect(page).toHaveURL('/posts?page=2');
	const last = page.getByRole('link', { name: 'Blocks are page sections' });
	await expect(last).toBeVisible();

	await last.click();
	await expect(page).toHaveURL('/posts/blocks');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Blocks are page sections');
	await expect(page).toHaveTitle('Blocks are page sections - Svelte CMS');
	expect(errors).toEqual([]);

	expect(await (await request.get('/posts?page=2')).text()).toContain('Blocks are page sections');
	expect((await request.get('/posts?page=999')).status()).toBe(404);
	expect((await request.get('/about?page=999')).status()).toBe(200);
	expect((await request.get('/posts/[slug]')).status()).toBe(404);
	expect((await request.get('/posts/missing')).status()).toBe(404);
});

test('fills the cards of a block with posts', async ({ page, request }) => {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await button(page, 'New page').click();
	await dialog(page).getByLabel('Title').fill('Cards');
	await dialog(page).getByLabel('Path').fill('/filled-cards');
	await button(page, 'Create page').click();
	await expect(page.getByRole('heading', { name: 'Page: /filled-cards' })).toBeVisible();

	await button(page, 'Add block').click();
	await page.getByRole('option', { name: 'Cards', exact: true }).click();
	await button(page, 'Connect Cards').click();
	await page.getByRole('menuitem', { name: 'Posts' }).click();

	const cards = page.getByRole('group', { name: 'Cards', exact: true });
	const choose = async (name: string, option: string) => {
		await cards.getByRole('combobox', { name, exact: true }).first().click();
		await page.getByRole('option', { name: option, exact: true }).click();
	};
	await expect(cards.getByRole('combobox', { name: 'Link', exact: true })).toContainText(
		'Post Address'
	);
	await expect(button(page, 'Share Cards')).toBeHidden();
	await choose('Sort by', 'Date');
	await choose('Description', 'Post Excerpt');
	await cards.getByLabel('On each page').fill('2');
	const visitors = cards.getByRole('group', { name: 'For visitors' });
	await visitors.getByRole('combobox', { name: 'Filter by' }).click();
	await page.getByRole('option', { name: 'Category' }).click();
	await page.keyboard.press('Escape');

	// Cards need a title, so the page can't be published without one.
	await choose('Title', 'None');
	await save(page);
	await button(page, 'Publish').click();
	await expect(cards).toContainText('Choose what to show here');
	await choose('Title', 'Post Title');
	await save(page);
	await page.reload({ waitUntil: 'networkidle' });
	await expect(cards.getByLabel('On each page')).toHaveValue('2');
	await expect(visitors.getByRole('combobox', { name: 'Filter by' })).toHaveText('Category');
	await expect(visitors.getByRole('combobox', { name: 'Sort by' })).toHaveText('Nothing');
	await button(page, 'Publish').click();
	await button(page, 'Publish page').click();
	await expect(page.getByText('/filled-cards is live')).toBeVisible();

	const first = await (await request.get('/filled-cards')).text();
	expect(first).toContain('One page for every post');
	expect(first).toContain('A single page shows all posts');
	expect(first).toContain('July 15, 2026');
	expect(first).toContain('href="/posts/collections"');
	expect(first).not.toContain('Images in every size');
	expect(await (await request.get('/filled-cards?page=2')).text()).toContain(
		'Images in every size'
	);
	expect((await request.get('/filled-cards?page=999')).status()).toBe(404);
	const guides = await (await request.get('/filled-cards?category=guides')).text();
	expect(guides).toContain('Old links keep working');
	expect(guides).not.toContain('One page for every post');
	// Nobody turned on the search here.
	expect(await (await request.get('/filled-cards?search=drafts')).text()).toContain(
		'One page for every post'
	);

	// Without pages, it only shows the first ones.
	expect(first).toContain('aria-label="Pagination"');
	await cards.getByRole('switch', { name: 'Split into pages' }).click();
	await expect(cards.getByLabel('At most')).toHaveValue('2');
	await save(page);
	await button(page, 'Publish').click();
	await button(page, 'Publish page').click();
	await expect(page.getByText('/filled-cards is live').last()).toBeVisible();
	await expect(button(page, 'Publish')).toBeDisabled();
	const single = await (await request.get('/filled-cards')).text();
	expect(single).toContain('One page for every post');
	expect(single).not.toContain('Images in every size');
	expect(single).not.toContain('aria-label="Pagination"');
});

test('filters the posts in a list, and shows the same text on each', async ({ page, request }) => {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await button(page, 'New page').click();
	await dialog(page).getByLabel('Title').fill('Filtered');
	await dialog(page).getByLabel('Path').fill('/filtered-cards');
	await button(page, 'Create page').click();
	await expect(page.getByRole('heading', { name: 'Page: /filtered-cards' })).toBeVisible();
	await button(page, 'Add block').click();
	await page.getByRole('option', { name: 'Cards', exact: true }).click();
	await button(page, 'Connect Cards').click();
	await page.getByRole('menuitem', { name: 'Posts' }).click();

	const choose = async (within: Locator, name: string, option: string) => {
		await within.getByRole('combobox', { name, exact: true }).click();
		await page.getByRole('option', { name: option, exact: true }).click();
	};
	const cards = page.getByRole('group', { name: 'Cards', exact: true });
	const linkText = cards.getByRole('group', { name: 'Link text', exact: true });
	await choose(cards, 'Link text', 'Static');
	await linkText.getByLabel('Value').fill('Read all of it');

	const filter = (index: number) => cards.getByRole('group', { name: `Filter ${index}` });
	await button(page, 'Add to Filters').click();
	await choose(filter(1), 'Field', 'Category');
	// There is no current post on this page.
	await filter(1).getByRole('combobox', { name: 'Condition' }).click();
	await expect(page.getByRole('option')).toHaveText(['Is', 'Is not']);
	await page.keyboard.press('Escape');
	await chooseItem(page, filter(1), 'Value', 'News');
	await button(page, 'Add to Filters').click();
	await choose(filter(2), 'Condition', 'Contains');
	await save(page);

	await button(page, 'Publish').click();
	await expect(filter(2)).toContainText('Enter a value');
	await filter(2).getByLabel('Value').fill('EVERY');
	await save(page);
	await page.reload({ waitUntil: 'networkidle' });
	// Folded, they say what they do.
	await expect(filter(1)).toContainText('Category is News');
	await filter(2).getByText('Title contains EVERY').click();
	await expect(filter(2).getByLabel('Value')).toHaveValue('EVERY');
	await expect(linkText.getByLabel('Value')).toHaveValue('Read all of it');
	await button(page, 'Publish').click();
	await button(page, 'Publish page').click();
	await expect(page.getByText('/filtered-cards is live')).toBeVisible();

	const html = await (await request.get('/filtered-cards')).text();
	expect(html).toContain('Read all of it');
	expect(html).toContain('Images in every size');
	expect(html).toContain('One page for every post');
	expect(html).not.toContain('Write it once');
	expect(html).not.toContain('Drafts stay private');
});

test('lets visitors filter, sort and search a list', async ({ page, request }) => {
	const errors: Error[] = [];
	page.on('pageerror', (error) => errors.push(error));
	const titles = page.locator('main article h3');
	const link = (name: string) => page.getByRole('main').getByRole('link', { name, exact: true });

	await page.goto('/posts', { waitUntil: 'networkidle' });
	await expect(link('All')).toHaveAttribute('aria-current', 'true');
	// The page stays where it is.
	await page.evaluate(() => scrollTo(0, 100));
	await link('News').click();
	await expect(page).toHaveURL('/posts?category=news');
	await expect(titles).toHaveCount(3);
	expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
	await expect(titles.first()).toHaveText('One page for every post');
	await expect(titles.filter({ hasText: 'Drafts stay private' })).toHaveCount(0);
	await expect(link('News')).toHaveAttribute('aria-current', 'true');

	const sort = page.getByRole('combobox', { name: 'Sort by' });
	await expect(sort).toHaveText('Date: newest first');
	await sort.click();
	await page.getByRole('option', { name: 'Title: A to Z' }).click();
	await expect(page).toHaveURL('/posts?category=news&sort=title');
	await expect(titles.first()).toHaveText('Images in every size');
	await link('Featured').click();
	await expect(titles).toHaveText(['One page for every post']);

	// Searching keeps the other choices.
	const search = page.getByRole('searchbox', { name: 'Search' });
	// It searches while typing, and keeps what was typed in the meantime.
	await search.pressSequentially('every');
	await expect(page).toHaveURL(/category=news&sort=title&featured=true&search=every$/);
	await expect(titles).toHaveText(['One page for every post']);
	await expect(search).toBeFocused();
	await search.fill('nothing like this');
	await expect(page).toHaveURL(/category=news&sort=title&featured=true&search=nothing/);
	await expect(page.getByText('Nothing found')).toBeVisible();
	await link('Show all').click();
	await expect(page).toHaveURL('/posts?sort=title');
	await expect(search).toHaveValue('');
	await expect(titles).toHaveCount(6);
	await page.goBack();
	await expect(page.getByText('Nothing found')).toBeVisible();
	await expect(search).toHaveValue('nothing like this');
	// All of the typing is one step back.
	await page.goBack();
	await expect(page).toHaveURL('/posts?category=news&sort=title&featured=true');
	await expect(search).toHaveValue('');
	await search.fill('page');
	await search.press('Enter');
	await expect(page).toHaveURL(/search=page$/);
	await page.getByRole('link', { name: 'Clear search' }).click();
	await expect(page).toHaveURL('/posts?category=news&sort=title&featured=true');
	await expect(titles).toHaveCount(1);
	expect(errors).toEqual([]);

	// All of it works without JavaScript, where the orders are links.
	expect(await (await request.get('/posts')).text()).toMatch(
		/<noscript>.*href="\/posts\?sort=title"/s
	);
	const found = await (await request.get('/posts?search=REDIRECT')).text();
	expect(found).toContain('Old links keep working');
	expect(found).not.toContain('Drafts stay private');
	expect(found).toMatch(/<link rel="canonical" href="[^"?]*\/posts"/);
	expect(await (await request.get('/posts?page=2')).text()).toMatch(
		/<link rel="canonical" href="[^"?]*\/posts\?page=2"/
	);
	// The other pages keep what was chosen, and end earlier.
	const sorted = await (await request.get('/posts?sort=title')).text();
	expect(sorted).toContain('/posts?sort=title&amp;page=2');
	expect((await request.get('/posts?category=news&search=webp&page=2')).status()).toBe(404);
	// Whatever isn't an option has no effect.
	const unknown = await (await request.get('/posts?category=gone&sort=body&title=x')).text();
	expect(unknown).toContain('One page for every post');
});

test('shows related posts next to a post', async ({ page }) => {
	await page.goto('/posts/media', { waitUntil: 'networkidle' });
	const related = page.locator('section').filter({ hasText: 'Related posts' }).locator('h3');
	await expect(related).toHaveText(['One page for every post', 'Write it once']);
	await expect(page.getByText('Read more')).toHaveCount(2);
});

test('relates posts to a category, seen from both sides', async ({ page, request }) => {
	const html = async (path: string) => (await request.get(path)).text();
	const related = page.getByRole('region', { name: 'Posts', exact: true });

	await page.goto('/_/admin/collections/categories', { waitUntil: 'networkidle' });
	await button(page, 'New category').click();
	await dialog(page).getByLabel('Name').fill('Tutorials');
	await button(page, 'Create category').click();
	await expect(page.getByRole('heading', { name: 'Category: Tutorials', level: 1 })).toBeVisible();
	await expect(related).toContainText('Nothing here yet.');
	const category = page.url();

	await createPost(page, 'Related to a category');
	await chooseItem(page, page, 'Category', 'Tutorials');
	// Its category is still a draft, which visitors don't see.
	await expect(page.getByRole('group', { name: 'Category' })).toContainText('Draft');
	await fillPost(page, 'About relations');
	await save(page);
	await publish(page);
	expect(await html('/posts/related-to-a-category')).not.toContain('Tutorials');
	expect((await request.get('/categories/tutorials')).status()).toBe(404);

	// From the post to its category, and from there to its posts.
	await page.getByRole('link', { name: 'Tutorials', exact: true }).click();
	await expect(page).toHaveURL(category);
	await expect(related.getByRole('listitem')).toHaveCount(1);
	await publish(page);
	expect(await html('/posts/related-to-a-category')).toContain('Tutorials');
	const live = await html('/categories/tutorials');
	expect(live).toContain('<title>Tutorials - Svelte CMS</title>');
	expect(live).toContain('href="/posts/related-to-a-category"');
	expect(live).not.toContain('Images in every size');
	expect(await html('/posts?category=tutorials')).toContain('Related to a category');

	await button(page, 'Delete').click();
	await expect(page.getByRole('alertdialog')).toContainText(
		'It is used in the Post “Related to a category”'
	);
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect(page.getByRole('alertdialog')).toBeHidden();
	await related.getByRole('link', { name: 'Related to a category' }).click();
	await expect(page.getByRole('heading', { name: 'Post: Related to a category' })).toBeVisible();

	await page.goto(category, { waitUntil: 'networkidle' });
	await button(page, 'Delete').click();
	await button(page, 'Delete item').click();
	await skipRedirect(page);
	await expect(page).toHaveURL('/_/admin/collections/categories');
	const old = await request.get('/posts/related-to-a-category');
	expect(old.status()).toBe(200);
	expect(await old.text()).not.toContain('Tutorials');

	await page.goto('/_/admin/collections/posts?search=Related+to+a', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: 'Related to a category' }).click();
	const field = page.getByRole('group', { name: 'Category' });
	await expect(field).toContainText('This category was deleted.');
	await button(page, 'Remove Category').click();
	await button(page, 'Remove category').click();
	await expect(field).not.toContainText('deleted');
	await expect(button(page, 'Choose Category')).toBeVisible();
	await save(page);
});

test('chooses the posts of a category in bulk', async ({ page, request }) => {
	const html = async (path: string) => (await request.get(path)).text();
	const titles = ['Bulk one', 'Bulk two', 'Bulk three'];
	for (const title of titles) {
		await createPost(page, title);
		if (title === 'Bulk three') continue;
		await fillPost(page, 'In bulk');
		await save(page);
		await publish(page);
	}

	await page.goto('/_/admin/collections/categories', { waitUntil: 'networkidle' });
	await button(page, 'New category').click();
	await dialog(page).getByLabel('Name').fill('Bulk');
	await button(page, 'Create category').click();
	await expect(page.getByRole('heading', { name: 'Category: Bulk', level: 1 })).toBeVisible();
	const category = page.url();
	await publish(page);

	// All that match a search, and what visitors see changes at once.
	const related = page.getByRole('region', { name: 'Posts', exact: true });
	await button(page, 'Choose Posts').click();
	await dialog(page).getByRole('searchbox').fill('Bulk ');
	await expect(dialog(page).getByRole('listitem')).toHaveCount(3);
	await dialog(page).getByRole('checkbox', { name: 'All on this page' }).click();
	await expect(dialog(page)).toContainText('3 to add, 0 to remove');
	await dialog(page).getByRole('checkbox', { name: 'Bulk one' }).click();
	await expect(dialog(page)).toContainText('2 to add, 0 to remove');
	await dialog(page).getByRole('checkbox', { name: 'Bulk one' }).click();
	await dialog(page).getByRole('switch').click();
	await dialog(page).getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('3 posts changed')).toBeVisible();
	await expect(dialog(page)).toBeHidden();
	await expect(related.getByRole('listitem')).toHaveCount(3);
	const live = await html('/categories/bulk');
	expect(live).toContain('Bulk one');
	expect(live).toContain('Bulk two');
	expect(live).not.toContain('Bulk three');

	// Only in the draft, this time. Those that were chosen come first, in the order that is picked.
	await button(page, 'Choose Posts').click();
	const already = dialog(page).getByRole('list', { name: 'Chosen already' }).getByRole('listitem');
	await expect(already).toHaveText([/Bulk three/, /Bulk two/, /Bulk one/]);
	await dialog(page).getByRole('checkbox', { name: 'Bulk one' }).click();
	await expect(already).toHaveCount(3);
	await dialog(page).getByRole('checkbox', { name: 'Bulk one' }).click();
	await button(page, 'Sort: Newest first').click();
	await page.getByRole('menuitemradio', { name: 'Title: A to Z' }).click();
	await expect(already).toHaveText([/Bulk one/, /Bulk three/, /Bulk two/]);
	await button(page, 'Sort: Title: A to Z').click();
	await page.getByRole('menuitemcheckbox', { name: 'Chosen ones at the top' }).click();
	await expect(already).toHaveCount(0);
	await dialog(page).getByRole('searchbox').fill('Bulk one');
	await expect(dialog(page).getByRole('listitem')).toHaveCount(1);
	await dialog(page).getByRole('checkbox', { name: 'Bulk one' }).click();
	await expect(dialog(page)).toContainText('0 to add, 1 to remove');
	await dialog(page).getByRole('button', { name: 'Save' }).click();
	await expect(dialog(page)).toBeHidden();
	await expect(related.getByRole('listitem')).toHaveCount(2);
	expect(await html('/categories/bulk')).toContain('Bulk one');

	// The rest is in the list of posts, which remembers the filters on the way back.
	await page.getByRole('link', { name: 'Show all in Posts' }).click();
	const rows = page.locator('tbody tr');
	await expect(rows).toHaveCount(2);
	await expect(rows.first()).toContainText('Bulk');
	await expect(button(page, 'Category: Bulk')).toBeVisible();
	// The heading of the column has the same name.
	await button(page, 'Status').first().click();
	await page.getByRole('menuitemradio', { name: 'Draft' }).click();
	await expect(rows).toHaveCount(1);
	const list = page.url();
	expect(list).toContain('status=draft');
	await page.getByRole('link', { name: 'Bulk three' }).click();
	await page.getByRole('link', { name: 'Back to Posts' }).click();
	await expect(page).toHaveURL(list);
	await page.getByLabel('Search Posts').fill('nothing like this');
	await expect(page.getByText('Nothing found.')).toBeVisible();
	await button(page, 'Clear filters').click();
	await page.getByLabel('Search Posts').fill('Bulk one');
	await expect(rows).toHaveCount(1);
	await expect(rows).toContainText('Unpublished changes');

	await page.goto(category, { waitUntil: 'networkidle' });
	await expect(related.getByRole('listitem')).toHaveCount(2);
});

test('relates posts to each other, in a circle', async ({ page, request }) => {
	const html = async (path: string) => (await request.get(path)).text();
	const editors: string[] = [];
	for (const title of ['Circle one', 'Circle two']) {
		await createPost(page, title);
		await fillPost(page, 'Round and round');
		await save(page);
		await publish(page);
		editors.push(page.url());
	}

	// The second one points to the first, but can't point to itself.
	const field = page.getByRole('group', { name: 'Read next' });
	await button(page, 'Choose Read next').click();
	await dialog(page).getByRole('searchbox').fill('Circle');
	await expect(dialog(page).getByRole('listitem')).toHaveText([/Circle one/]);
	await dialog(page).getByRole('checkbox', { name: 'Circle one' }).click();
	await button(page, 'Use 1 chosen').click();
	await expect(field.getByRole('listitem')).toHaveText([/Circle one/]);
	await save(page);
	await publish(page);
	expect(await html('/posts/circle-two')).toContain('href="/posts/circle-one"');
	expect(await html('/posts/circle-one')).not.toContain('href="/posts/circle-two"');

	// The other way around, from the side of what it points to.
	const related = page.getByRole('region', { name: 'Posts: Read next' });
	await expect(related).toContainText('Nothing here yet.');
	await button(page, 'Choose Posts: Read next').click();
	await dialog(page).getByRole('searchbox').fill('Circle');
	await expect(dialog(page).getByRole('listitem')).toHaveText([/Circle one/]);
	await dialog(page).getByRole('checkbox', { name: 'Circle one' }).click();
	await dialog(page).getByRole('switch').click();
	await dialog(page).getByRole('button', { name: 'Save' }).click();
	await expect(dialog(page)).toBeHidden();
	await expect(related.getByRole('link', { name: 'Circle one' })).toBeVisible();
	expect(await html('/posts/circle-one')).toContain('href="/posts/circle-two"');
	expect(await html('/posts/circle-two')).toContain('href="/posts/circle-one"');

	await page.goto(editors[0] ?? '', { waitUntil: 'networkidle' });
	await expect(field.getByRole('listitem')).toHaveText([/Circle two/]);
	await expect(related.getByRole('link', { name: 'Circle two' })).toBeVisible();
});

test('filters posts, and remembers which columns to show', async ({ page }) => {
	await page.goto('/_/admin/collections/posts?search=Drafts+stay', { waitUntil: 'networkidle' });
	const headers = page.getByRole('columnheader').filter({ hasNot: page.getByRole('checkbox') });
	await expect(headers).toHaveText([
		'Title',
		'Category',
		'Tags',
		'Date',
		'Created',
		'Updated',
		'Status',
		'Actions'
	]);
	const row = page.locator('tbody tr');
	await expect(row).toContainText('Guides');
	await expect(row).toContainText('Editing');
	await expect(row).toContainText('2026-03-15');

	await button(page, 'Columns').click();
	await page.getByRole('menuitemcheckbox', { name: 'Tags' }).click();
	await page.getByRole('menuitemcheckbox', { name: 'Slug' }).click();
	await page.keyboard.press('Escape');
	const chosen = ['Title', 'Slug', 'Category', 'Date', 'Created', 'Updated', 'Status', 'Actions'];
	await expect(headers).toHaveText(chosen);
	await page.reload({ waitUntil: 'networkidle' });
	await expect(headers).toHaveText(chosen);

	// There can be too many items for a menu, so they are chosen in a dialog.
	await button(page, 'Tags').first().click();
	await page.getByRole('menuitem', { name: 'Choose a tag…' }).click();
	await dialog(page).getByRole('button', { name: 'Visitors' }).click();
	await expect(page.getByText('Nothing found.')).toBeVisible();
	await button(page, 'Tags: Visitors').click();
	await page.getByRole('menuitemradio', { name: 'No tag' }).click();
	await expect(button(page, 'Tags: No tag')).toBeVisible();
	await expect(page.getByText('Nothing found.')).toBeVisible();
	await button(page, 'Clear filters').click();
	await expect(row).toHaveCount(1);

	// The column is there before its values have loaded.
	await button(page, 'Columns').click();
	await page.getByRole('menuitemcheckbox', { name: 'Tags' }).click();
	await page.keyboard.press('Escape');
	await expect(headers).toHaveText([
		'Title',
		'Slug',
		'Category',
		'Tags',
		'Date',
		'Created',
		'Updated',
		'Status',
		'Actions'
	]);
	await expect(row).toContainText('Editing');
});

test('many chosen items scroll in their field, and can be folded', async ({ page }) => {
	const titles = [
		'One page for every post',
		'Write it once',
		'Images in every size',
		'Old links keep working',
		'Drafts stay private',
		'Layouts are shared',
		'Blocks are page sections'
	];
	await createPost(page, 'Points to many');
	const field = page.getByRole('group', { name: 'Read next' });
	const items = field.getByRole('listitem');
	const choose = async (...names: string[]) => {
		await button(page, 'Choose Read next').click();
		for (const name of names) {
			await dialog(page).getByRole('searchbox').fill(name);
			await expect(dialog(page).getByRole('listitem')).toHaveCount(1);
			await dialog(page).getByRole('checkbox', { name }).click();
		}
		await dialog(page).getByRole('button', { name: /^Use/ }).click();
		await expect(dialog(page)).toBeHidden();
	};
	const fold = field.getByRole('button', { name: /^Read next/ });
	await expect(fold).toBeHidden();

	await choose(...titles.slice(0, 6));
	await expect(items).toHaveCount(6);
	const height = async () => (await field.boundingBox())?.height ?? 0;
	const withSix = await height();

	// Another one hardly makes it higher.
	await choose('Blocks are page sections');
	await expect(items).toHaveCount(7);
	expect((await height()) - withSix).toBeLessThan(30);
	await expect(items.last()).not.toBeInViewport({ ratio: 1 });

	// Dragging scrolls the items, so that one can go from the first place to the last.
	const scroller = field.getByRole('list').locator('..');
	await scroller.evaluate((element) => element.scrollIntoView({ block: 'center' }));
	const list = await scroller.boundingBox();
	if (!list) throw new Error('The items are not visible');
	await items.first().getByRole('button', { name: /^Move/ }).hover();
	await page.mouse.down();
	await page.mouse.move(list.x + 20, list.y + list.height - 8, { steps: 8 });
	await expect(items.last()).toBeInViewport({ ratio: 0.9 });
	await page.mouse.up();
	await expect(items).toHaveText([...titles.slice(1), titles[0] ?? '']);

	await fold.click();
	await expect(items).toHaveCount(0);
	await expect(fold).toHaveText(/7/);
	// Choosing unfolds them, to show what was chosen.
	await button(page, 'Choose Read next').click();
	await dialog(page).getByRole('checkbox', { name: 'Write it once' }).click();
	await button(page, 'Use 6 chosen').click();
	await expect(items).toHaveCount(6);
});

test('fills in a random ID instead of a slug', async ({ page }) => {
	await page.goto('/_/admin/collections/series', { waitUntil: 'networkidle' });
	await expect(page.getByRole('columnheader', { name: 'ID', exact: true })).toBeVisible();

	await button(page, 'New series').click();
	const id = dialog(page).getByLabel('ID', { exact: true });
	await expect(id).toHaveValue(/^[2-9a-z]{8}$/);
	const first = await id.inputValue();
	await dialog(page).getByLabel('Name').fill('With an ID');
	await expect(id).toHaveValue(first);
	await button(page, 'Generate another ID').click();
	await expect(id).not.toHaveValue(first);
	await expect(id).toHaveValue(/^[2-9a-z]{8}$/);
	const second = await id.inputValue();
	await button(page, 'Create series').click();
	await expect(page.getByRole('heading', { name: 'Series: With an ID' })).toBeVisible();

	await button(page, 'Edit ID').click();
	await expect(id).toHaveValue(second);
	await id.fill('first-steps');
	await dialog(page).getByRole('button', { name: 'Save' }).click();
	await expect(dialog(page)).toContainText('There is already an item at "first-steps"');
	await id.fill('ID-0042');
	await dialog(page).getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('ID changed')).toBeVisible();

	await page.getByRole('link', { name: 'Back to Series' }).click();
	const row = page.getByRole('row').filter({ hasText: 'With an ID' });
	await expect(row).toContainText('ID-0042');
});

test('points to many items, and to each only once if it is unique', async ({ page }) => {
	const series = async (name: string) => {
		await page.goto('/_/admin/collections/series', { waitUntil: 'networkidle' });
		await button(page, 'New series').click();
		await dialog(page).getByLabel('Name').fill(name);
		await button(page, 'Create series').click();
		await expect(page.getByRole('heading', { name: `Series: ${name}` })).toBeVisible();
	};
	const add = async (...titles: string[]) => {
		await button(page, 'Choose Posts').click();
		for (const title of titles) {
			await dialog(page).getByRole('searchbox').fill(title);
			await expect(dialog(page).getByRole('listitem')).toHaveCount(1);
			await dialog(page).getByRole('checkbox', { name: title }).click();
		}
		await dialog(page).getByRole('button', { name: /^Use/ }).click();
		await expect(dialog(page)).toBeHidden();
	};
	await createPost(page, 'Unique one');
	const post = page.url();
	await createPost(page, 'Unique two');

	await series('First unique');
	const first = page.url();
	await add('Unique one', 'Unique two');
	const posts = page.getByRole('group', { name: 'Posts' }).getByRole('listitem');
	await expect(posts).toHaveText([/Unique one/, /Unique two/]);
	await button(page, 'Move Unique two').press('Space');
	await page.keyboard.press('ArrowUp');
	await page.keyboard.press('Space');
	await expect(posts).toHaveText([/Unique two/, /Unique one/]);
	await button(page, 'Remove Unique two').click();
	await expect(posts).toHaveText([/Unique one/]);
	await save(page);
	await publish(page);

	// Another series can't have it.
	await series('Second unique');
	await button(page, 'Choose Posts').click();
	await dialog(page).getByRole('searchbox').fill('Unique one');
	await expect(dialog(page)).toContainText('Already used by “First unique”');
	await expect(dialog(page).getByRole('checkbox', { name: 'Unique one' })).toBeDisabled();
	await page.keyboard.press('Escape');

	// From the side of the post, one takes the place of the other.
	await page.goto(post, { waitUntil: 'networkidle' });
	const related = page.getByRole('region', { name: 'Series', exact: true });
	await expect(related.getByRole('listitem')).toHaveText([/First unique/]);
	await button(page, 'Choose Series').click();
	await dialog(page).getByRole('searchbox').fill('Second unique');
	await dialog(page).getByRole('checkbox', { name: 'Second unique' }).click();
	await expect(dialog(page)).toContainText('1 to add, 1 to remove');
	await dialog(page).getByRole('button', { name: 'Save' }).click();
	await expect(dialog(page)).toBeHidden();
	await expect(related.getByRole('listitem')).toHaveText([/Second unique/]);

	// The other one is still live with it, so this one can't be yet.
	await related.getByRole('link', { name: 'Second unique' }).click();
	await expect(page.getByRole('heading', { name: 'Series: Second unique' })).toBeVisible();
	const second = page.url();
	await button(page, 'Publish').click();
	await button(page, 'Publish item').click();
	await expect(page.getByRole('alertdialog')).toContainText(
		'The live version of the Series “First unique” already has this post'
	);
	await page.goto(first, { waitUntil: 'networkidle' });
	await publish(page);
	await page.goto(second, { waitUntil: 'networkidle' });
	await publish(page);
});

test('filters a list by the category that the page shows', async ({ page }) => {
	await page.goto(`/_/admin/pages?search=${encodeURIComponent('/categories')}`, {
		waitUntil: 'networkidle'
	});
	await page.getByRole('link', { name: '/categories/[slug]', exact: true }).click();
	await page.getByRole('navigation', { name: 'Blocks' }).getByText('Cards').first().click();
	const cards = page.getByRole('group', { name: 'Cards', exact: true });
	await cards.getByText('Category is this category').click();
	await expect(cards.getByRole('combobox', { name: 'Condition' })).toHaveText('Is this category');

	await page.goto('/categories/news', { waitUntil: 'networkidle' });
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('News');
	await expect(page.locator('main article h3')).toHaveText([
		'One page for every post',
		'Write it once',
		'Images in every size'
	]);
});

test('fits the form of a filled list on a phone', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 800 });
	await page.goto(`/_/admin/pages?search=${encodeURIComponent('[slug]')}`, {
		waitUntil: 'networkidle'
	});
	await page.getByRole('link', { name: '/posts/[slug]', exact: true }).click();
	await page.getByRole('navigation', { name: 'Blocks' }).getByText('Related posts').click();

	const panel = page.getByRole('region', { name: 'Cards', exact: true });
	await panel.getByText('Category same as this post').click();
	const condition = panel.getByRole('combobox', { name: 'Condition' });
	await expect(condition).toContainText('Same as this post');
	const [outer, inner] = [await panel.boundingBox(), await condition.boundingBox()];
	if (!outer || !inner) throw new Error('Not visible');
	expect(outer.x + outer.width).toBeLessThanOrEqual(360);
	expect(inner.x + inner.width).toBeLessThan(outer.x + outer.width);
	expect(await condition.evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
	// Nothing is cut off at the side.
	const title = await panel.getByRole('textbox', { name: 'Title', exact: true }).boundingBox();
	expect((title?.x ?? 0) + (title?.width ?? 360)).toBeLessThan(outer.x + outer.width);
});

test('puts a normal page before an item with the same path', async ({ page, request }) => {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await button(page, 'New page').click();
	await dialog(page).getByLabel('Title').fill('Own page');
	await dialog(page).getByLabel('Path').fill('/posts/drafts');
	await button(page, 'Create page').click();
	await expect(page.getByRole('heading', { name: 'Page: /posts/drafts' })).toBeVisible();
	expect(await (await request.get('/posts/drafts')).text()).toContain('Drafts stay private');

	// There is no post to connect a block to here.
	await button(page, 'Add block').click();
	await page.getByRole('option', { name: 'Article', exact: true }).click();
	await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toBeVisible();
	await expect(button(page, 'Connect Title')).toBeHidden();
	await button(page, 'Remove Article').first().click();
	await button(page, 'Remove block').click();
	await expect(page.getByText('This page is empty')).toBeVisible();

	await button(page, 'Publish').click();
	await button(page, 'Publish page').click();
	await expect(page.getByText('is live')).toBeVisible();
	expect(await (await request.get('/posts/drafts')).text()).toContain('<title>Own page');
});

test('explains mistakes in the path of a page for items', async ({ page }) => {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await button(page, 'New page').click();
	await dialog(page).getByLabel('Title').fill('Second');
	await dialog(page).getByLabel('Path').fill('/second/[slug]');
	await button(page, 'Create page').click();
	await expect(dialog(page)).toContainText('Only a page that shows the items of a collection');

	await dialog(page).getByLabel('Kind').click();
	await page.getByRole('option', { name: 'A page for every item of Posts' }).click();
	await dialog(page).getByLabel('Path').fill('/second');
	await button(page, 'Create page').click();
	await expect(dialog(page)).toContainText('End the path with /[slug]');

	await dialog(page).getByLabel('Path').fill('/second/[slug]');
	await button(page, 'Create page').click();
	await expect(dialog(page)).toContainText('This collection already has a page for its items');
});

test('names the post when its cover is about to be deleted', async ({ page }) => {
	const picture = {
		create: { width: 200, height: 100, channels: 3, background: '#808080' }
	} as const;
	const image = page
		.getByRole('list', { name: 'Library' })
		.getByRole('button', { name: 'post-cover', exact: true });

	await createPost(page, 'With a cover');
	await page.getByRole('button', { name: 'Choose image' }).click();
	await page.getByLabel(/Drop images here/).setInputFiles({
		name: 'post-cover.png',
		mimeType: 'image/png',
		buffer: await sharp(picture).png().toBuffer()
	});
	await image.click();
	await expect(page.getByRole('group', { name: 'Cover' })).toContainText('post-cover');
	await save(page);

	await page.goto('/_/admin/media', { waitUntil: 'networkidle' });
	await image.click();
	await dialog(page).getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByRole('alertdialog')).toContainText('the Post “With a cover”');
});

test('refuses visitors and changes once the session is gone', async ({ page, context }) => {
	await page.goto('/_/admin/collections/posts', { waitUntil: 'networkidle' });
	await button(page, 'New post').click();
	await dialog(page).getByLabel('Title').fill('Intruding');
	const session = await context.cookies();
	await context.clearCookies();
	await button(page, 'Create post').click();
	await expect(page).toHaveURL('/_/admin/login');
	for (const path of ['/_/admin/collections', '/_/admin/collections/posts']) {
		await page.goto(path);
		await expect(page).toHaveURL('/_/admin/login');
	}

	await context.addCookies(session);
	await page.goto('/_/admin/collections/posts?search=Intruding');
	await expect(page.getByText('Nothing found.')).toBeVisible();
	await page.goto('/_/admin/collections/posts/missing');
	await expect(page.getByText('Item not found')).toBeVisible();
});
