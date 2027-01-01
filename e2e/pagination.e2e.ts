import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { testDatabaseUrl } from './database.js';

const sql = postgres(testDatabaseUrl, { max: 1, onnotice: () => {} });

const PER_PAGE = 24;
/** Sorts after everything the other tests made, and `-30` is the very last. */
const name = (index: number) => `zz-list-${String(index).padStart(2, '0')}`;
const names = Array.from({ length: 30 }, (_, index) => name(index + 1));

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
	const draft = { title: 'Listed', description: '', layout: 'main', blocks: [] };
	await sql`insert into cms.pages ${sql(names.map((name) => ({ path: `/${name}`, draft })))}`;
	await sql`insert into cms.redirects ${sql(names.map((name) => ({ from: `/${name}-old`, to: '/about' })))}`;
	await sql`insert into cms.media ${sql(
		names.map((name) => ({
			folder: crypto.randomUUID(),
			name: `${name}.txt`,
			type: 'text/plain',
			key_name: `${name}.txt`,
			file_name: `${name}.txt`,
			size: 1
		}))
	)}`;
});

test.afterAll(async () => {
	await sql`delete from cms.pages where path like '/zz-list-%'`;
	await sql`delete from cms.redirects where "from" like '/zz-list-%'`;
	await sql`delete from cms.media where name like 'zz-list-%'`;
	await sql.end();
});

const pagination = (page: Page) => page.getByRole('navigation', { name: 'Pagination' });
const next = (page: Page) => pagination(page).getByLabel(/next/i);

/** Goes to the last page of a table. Returns what the rows on all pages say. */
async function readAll(page: Page): Promise<string[]> {
	const rows = page.locator('tbody tr');
	const found: string[] = [];

	for (let number = 1; ; number++) {
		await expect(pagination(page).locator('[aria-current="page"]')).toHaveText(String(number));
		const texts = await rows.allInnerTexts();
		expect(texts.length).toBeLessThanOrEqual(PER_PAGE);
		found.push(...texts);
		if ((await next(page).getAttribute('aria-disabled')) === 'true') return found;
		expect(texts.length).toBe(PER_PAGE);

		await next(page).click();
		await expect(page).toHaveURL(new RegExp(`\\?page=${number + 1}$`));
		await expect(rows.first()).not.toHaveText(texts[0] ?? '', { useInnerText: true });
	}
}

for (const { list, path, total } of [
	{ list: 'pages', path: '/_/admin/pages', total: () => sql`select count(*)::int from cms.pages` },
	{
		list: 'redirects',
		path: '/_/admin/redirects',
		total: () => sql`select count(*)::int from cms.redirects`
	}
]) {
	test(`goes through the ${list}`, async ({ page }) => {
		await page.goto(path, { waitUntil: 'networkidle' });
		const found = await readAll(page);

		const [counted] = await total();
		expect(found.length).toBe(counted?.count);
		expect(new Set(found).size).toBe(found.length);

		const last = page.getByRole('button', { name: /^Actions for \/zz-list-30/ });
		await expect(last).toBeVisible();
		await page.reload({ waitUntil: 'networkidle' });
		await expect(last).toBeVisible();
		await page.goBack();
		await expect(last).toBeHidden();

		// Past the end is the last page, and nonsense is the first.
		await page.goto(`${path}?page=999`, { waitUntil: 'networkidle' });
		await expect(last).toBeVisible();
		await page.goto(`${path}?page=nonsense`, { waitUntil: 'networkidle' });
		await expect(pagination(page).locator('[aria-current="page"]')).toHaveText('1');
	});
}

for (const { list, path, scroller, top } of [
	{ list: 'pages', path: '/_/admin/pages', scroller: '[data-slot=table-container]', top: 'thead' },
	{
		list: 'files',
		path: '/_/admin/media',
		scroller: 'div:has(> ul[aria-label=Library])',
		top: 'main input[type=search]'
	}
]) {
	test(`only scrolls the ${list}, unless the window is low`, async ({ page }) => {
		const panel = page.locator(scroller);
		const scrolled = () => panel.evaluate((element) => element.scrollTop);
		const pageScroll = () => page.evaluate(() => scrollY);
		await page.setViewportSize({ width: 1280, height: 720 });
		await page.goto(path, { waitUntil: 'networkidle' });
		await expect(pagination(page)).toBeInViewport({ ratio: 1 });
		const before = await page.locator(top).boundingBox();

		await panel.hover();
		await page.mouse.wheel(0, 5000);
		await expect.poll(scrolled).toBeGreaterThan(100);
		expect(await pageScroll()).toBe(0);
		expect(await page.locator(top).boundingBox()).toEqual(before);
		await expect(pagination(page)).toBeInViewport({ ratio: 1 });

		// Another page of the list starts at the top.
		await next(page).click();
		await expect(pagination(page).locator('[aria-current="page"]')).toHaveText('2');
		await expect.poll(scrolled).toBe(0);

		// The pages of the list are part of what has to fit, so nothing is left to scroll to.
		const rest = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
		expect(await rest()).toBe(0);

		// There is always room for a few rows. If the rest doesn't fit then, the page scrolls to it.
		await page.setViewportSize({ width: 1280, height: 484 });
		const area = await panel.boundingBox();
		expect(area?.height).toBeGreaterThan(250);
		await pagination(page).scrollIntoViewIfNeeded();
		await expect(pagination(page)).toBeInViewport({ ratio: 1 });
		const [low, buttons] = [await panel.boundingBox(), await pagination(page).boundingBox()];
		expect(buttons?.y).toBeGreaterThanOrEqual((low?.y ?? 0) + (low?.height ?? 0));

		await page.setViewportSize({ width: 390, height: 780 });
		await page.goto(path, { waitUntil: 'networkidle' });
		await page.mouse.move(200, 500);
		await page.mouse.wheel(0, 500);
		await expect.poll(pageScroll).toBeGreaterThan(100);
		expect(await scrolled()).toBe(0);
	});
}

test('keeps the order on the next page', async ({ page }) => {
	await page.goto('/_/admin/pages?search=zz-list', { waitUntil: 'networkidle' });
	const first = page.locator('tbody tr').first();
	await page.getByRole('button', { name: 'Path', exact: true }).click();
	await expect(first).toContainText(name(30));
	await next(page).click();
	await expect(page).toHaveURL('/_/admin/pages?search=zz-list&sort=-path&page=2');
	await expect(first).toContainText(name(30 - PER_PAGE));
	// Another order starts with the first page.
	await page.getByRole('button', { name: 'Path', exact: true }).click();
	await expect(page).toHaveURL('/_/admin/pages?search=zz-list');
});

test('the editor leads back to the page of the list it was opened from', async ({ page }) => {
	const back = page.getByRole('link', { name: 'Back to pages' });
	await page.goto('/_/admin/pages?page=2', { waitUntil: 'networkidle' });
	// Not the first one, which other tests can move to another page of the list.
	const path = await page.locator('tbody').getByRole('link', { name: /^\// }).nth(2).innerText();
	await page.getByRole('link', { name: path, exact: true }).click();
	await expect(page.getByRole('heading', { name: `Page: ${path}` })).toBeVisible();
	await page.reload({ waitUntil: 'networkidle' });
	await back.click();
	await expect(page).toHaveURL('/_/admin/pages?page=2');
	await expect(page.getByRole('link', { name: path, exact: true })).toBeVisible();

	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: '/about', exact: true }).click();
	await back.click();
	await expect(page).toHaveURL('/_/admin/pages');
});

test('searches pages, and the editor leads back to the search', async ({ page }) => {
	const search = page.getByRole('searchbox');
	const rows = page.locator('tbody tr');
	await page.goto('/_/admin/pages?page=2', { waitUntil: 'networkidle' });
	await search.pressSequentially('ZZ-list', { delay: 30 });
	await expect(page).toHaveURL('/_/admin/pages?search=ZZ-list');
	await expect(rows).toHaveCount(PER_PAGE);
	await expect(search).toBeFocused();
	await next(page).click();
	await expect(page).toHaveURL('/_/admin/pages?search=ZZ-list&page=2');
	await expect(rows).toHaveCount(names.length - PER_PAGE);

	await page.getByRole('link', { name: '/zz-list-30' }).click();
	await page.getByRole('link', { name: 'Back to pages' }).click();
	await expect(page).toHaveURL('/_/admin/pages?search=ZZ-list&page=2');
	await expect(search).toHaveValue('ZZ-list');
	await expect(rows).toHaveCount(names.length - PER_PAGE);

	// Titles count, too. A search without results can be changed.
	await search.fill('listed');
	await expect(page).toHaveURL('/_/admin/pages?search=listed');
	await expect(rows).toHaveCount(PER_PAGE);
	await search.fill('zz_list');
	await expect(page.getByText('No pages found.')).toBeVisible();
	await search.fill('zz-list-07');
	await expect(rows).toHaveCount(1);

	// The sidebar leads to the whole list.
	await page.getByRole('link', { name: 'Pages', exact: true }).click();
	await expect(page).toHaveURL('/_/admin/pages');
	await expect(search).toHaveValue('');
	await expect(rows).toHaveCount(PER_PAGE);
});

test('searches both ends of redirects', async ({ page }) => {
	const search = page.getByRole('searchbox');
	const rows = page.locator('tbody tr');
	await page.goto('/_/admin/redirects', { waitUntil: 'networkidle' });
	await search.fill('list-05');
	await expect(rows).toHaveCount(1);
	await search.fill('/ABOUT');
	await expect(rows).toHaveCount(PER_PAGE);
	await search.fill('nothing like this');
	await expect(page.getByText('No redirects found.')).toBeVisible();
});

test('updates the open page of the list after a change', async ({ page }) => {
	await page.goto('/_/admin/redirects?page=999', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Actions for /zz-list-30-old' }).click();
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	await page.getByRole('button', { name: 'Delete redirect' }).click();
	await expect(page.getByRole('button', { name: 'Actions for /zz-list-30-old' })).toBeHidden();
	await expect(page.getByRole('button', { name: 'Actions for /zz-list-29-old' })).toBeVisible();
});

test('goes through the media library, and starts over for a search', async ({ page }) => {
	const items = page.getByRole('list', { name: 'Library' }).getByRole('listitem');
	const search = page.getByRole('searchbox');
	await page.goto('/_/admin/media', { waitUntil: 'networkidle' });
	// Without a search there are as many, so this first makes sure that it is applied.
	await search.fill('zz-list-0');
	await expect(items).toHaveCount(9);
	await search.fill('zz-list');
	await expect(items).toHaveCount(PER_PAGE);

	await next(page).click();
	await expect(items).toHaveCount(names.length - PER_PAGE);
	await expect(search).toBeInViewport();

	await search.fill('zz-list-0');
	await expect(items).toHaveCount(9);
	await expect(pagination(page)).toBeHidden();
	await search.fill('zz-list');
	await expect(items).toHaveCount(PER_PAGE);

	// What was just uploaded is always on the screen.
	await next(page).click();
	await expect(items).toHaveCount(names.length - PER_PAGE);
	await page.getByRole('button', { name: 'Upload files' }).click();
	await page
		.getByLabel(/Drop files here/)
		.setInputFiles({ name: 'zz-list-new.txt', mimeType: 'text/plain', buffer: Buffer.from('new') });
	await expect(items.first()).toContainText('zz-list-new.txt');
	await page.getByRole('button', { name: 'Delete zz-list-new.txt' }).click();
	await page.getByRole('button', { name: 'Delete file' }).click();
	await expect(items.first()).not.toContainText('zz-list-new.txt');
});

test('rows of layouts are as tall as those of pages', async ({ page }) => {
	const height = async (path: string) => {
		await page.goto(path, { waitUntil: 'networkidle' });
		// The last one, as a line between rows counts for half a pixel.
		return (await page.locator('tbody tr').last().boundingBox())?.height;
	};
	expect(await height('/_/admin/layouts')).toBe(await height('/_/admin/pages'));
});

test('the links to other pages keep a search whose results are still loading', async ({ page }) => {
	await page.goto('/_/admin/pages?search=zz-lis', { waitUntil: 'networkidle' });
	let release = () => {};
	const released = new Promise<void>((resolve) => (release = resolve));
	await page.route(/\/remote\//, async (route) => {
		await released;
		await route.continue();
	});
	await page.getByLabel('Search pages').fill('zz-list');
	await expect(page).toHaveURL('/_/admin/pages?search=zz-list');

	await expect(next(page)).toHaveAttribute('href', '?search=zz-list&page=2');
	await next(page).click();
	release();
	await expect(page).toHaveURL('/_/admin/pages?search=zz-list&page=2');
	await expect(pagination(page).locator('[aria-current="page"]')).toHaveText('2');
});
