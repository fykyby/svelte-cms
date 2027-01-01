import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { testDatabaseUrl } from './database.js';

const sql = postgres(testDatabaseUrl, { max: 1, onnotice: () => {} });

test.afterAll(() => sql.end());

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const select = (page: Page, name: string) =>
	page.getByRole('checkbox', { name: `Select ${name}`, exact: true });
const selectAll = (page: Page) => select(page, 'all on this page');
const question = (page: Page) => page.getByRole('alertdialog');
const rows = (page: Page) => page.locator('tbody tr');
const row = (page: Page, name: string) => rows(page).filter({ has: select(page, name) });

const open = (page: Page, path: string) => page.goto(path, { waitUntil: 'networkidle' });

/** Presses a button above the table, and the one in the dialog that it opens. */
async function run(page: Page, action: string, confirm: string) {
	await button(page, action).click();
	await question(page).getByRole('button', { name: confirm, exact: true }).click();
}

const pageDraft = (blocks: postgres.JSONValue[] = []) => ({
	title: 'Several',
	description: '',
	layout: 'main',
	blocks
});

test('publishes, unpublishes and deletes several pages', async ({ page, request }) => {
	const status = async (path: string) => (await request.get(path)).status();
	// A call to action needs a title.
	const wrong = { id: crypto.randomUUID(), type: 'cta', version: 1, data: {} };
	await sql`insert into cms.pages ${sql([
		{ path: '/bulk-a', draft: pageDraft() },
		{ path: '/bulk-b', draft: pageDraft([wrong]) },
		{ path: '/bulk-c', draft: pageDraft() }
	])}`;
	await open(page, '/_/admin/pages?search=bulk-');
	await expect(rows(page)).toHaveCount(3);

	await selectAll(page).click();
	await expect(page.getByText('3 selected')).toBeVisible();
	await expect(button(page, 'New page')).toBeHidden();
	await expect(button(page, 'Unpublish')).toBeDisabled();

	// The one with a mistake doesn't keep the others from going live.
	await run(page, 'Publish', 'Publish 3 pages');
	await expect(question(page)).toContainText("1 page wasn't published");
	await expect(question(page).getByRole('listitem')).toHaveCount(1);
	await expect(question(page).getByRole('listitem')).toContainText('/bulk-b');
	await expect(button(page, 'Close')).toBeFocused();
	await button(page, 'Close').click();
	await expect(question(page)).toBeHidden();
	await expect(page.getByText('1 selected')).toBeVisible();
	await expect(select(page, '/bulk-b')).toBeChecked();
	await expect(row(page, '/bulk-a')).toContainText('Published');
	expect(await Promise.all(['/bulk-a', '/bulk-b', '/bulk-c'].map(status))).toEqual([200, 404, 200]);

	// Only those that are live can be unpublished.
	await selectAll(page).click();
	await run(page, 'Unpublish', 'Unpublish 2 pages');
	await expect(question(page)).toBeHidden();
	await expect(button(page, 'New page')).toBeVisible();
	expect(await status('/bulk-a')).toBe(404);

	await select(page, '/bulk-a').click();
	await select(page, '/bulk-b').click();
	await run(page, 'Delete', 'Delete 2 pages');
	await expect(rows(page)).toHaveCount(1);
	await expect(row(page, '/bulk-c')).toBeVisible();
	await expect(button(page, 'New page')).toBeVisible();
});

test('publishes and deletes several items', async ({ page }) => {
	const post = { version: 1, data: { title: 'Bulk post' } };
	const [saved] = await sql`insert into cms.items ${sql({
		collection: 'posts',
		slug: 'bulk-post',
		draft: post
	})} returning id`;
	const series = (name: string, posts: string[]) => ({ version: 1, data: { name, posts } });
	const id = String(saved?.id);
	await sql`insert into cms.items ${sql([
		{
			collection: 'series',
			slug: 'bulkone1',
			draft: series('Bulk one', []),
			published: series('Bulk one', [id])
		},
		{
			collection: 'series',
			slug: 'bulktwo2',
			draft: series('Bulk two', [id]),
			published: null
		}
	])}`;

	await open(page, '/_/admin/collections/posts?search=bulk-post');
	await selectAll(page).click();
	await button(page, 'Delete').click();
	await expect(question(page)).toContainText('Series “Bulk two”');
	await button(page, 'Cancel').click();
	await expect(question(page)).toBeHidden();

	// Only one can have the post, so the second has to wait for the first, in whatever order they are.
	await open(page, '/_/admin/collections/series?search=bulk');
	await expect(rows(page)).toHaveCount(2);
	await selectAll(page).click();
	await run(page, 'Publish', 'Publish 2 series');
	await expect(question(page)).toBeHidden();
	await expect(row(page, 'Bulk one')).toContainText('Published');
	await expect(row(page, 'Bulk two')).toContainText('Published');

	await selectAll(page).click();
	await run(page, 'Delete', 'Delete 2 series');
	await expect(page.getByText('Nothing found.')).toBeVisible();

	await open(page, '/_/admin/collections/posts?search=bulk-post');
	await selectAll(page).click();
	await run(page, 'Delete', 'Delete 1 post');
	await expect(page.getByText('Nothing found.')).toBeVisible();
});

test('keeps the shared blocks that a page still has', async ({ page }) => {
	const draft = { type: 'cta', version: 1, data: { title: 'Several' } };
	const saved = await sql`insert into cms.shared_blocks ${sql([
		{ name: 'Bulk free', draft },
		{ name: 'Bulk used', draft }
	])} returning id, name`;
	const used = String(saved.find(({ name }) => name === 'Bulk used')?.id);
	await sql`insert into cms.pages ${sql({
		path: '/shared-by-bulk',
		draft: pageDraft([{ id: crypto.randomUUID(), shared: used }])
	})}`;

	await open(page, '/_/admin/shared-blocks?search=Bulk');
	await selectAll(page).click();
	await run(page, 'Publish', 'Publish 2 shared blocks');
	await expect(question(page)).toBeHidden();
	await expect(row(page, 'Bulk free')).toContainText('Published');

	await selectAll(page).click();
	await expect(button(page, 'Publish')).toBeDisabled();
	await run(page, 'Delete', 'Delete 2 shared blocks');
	await expect(question(page).getByRole('listitem')).toContainText('still used on /shared-by-bulk');
	await button(page, 'Close').click();
	await expect(rows(page)).toHaveCount(1);
	await expect(row(page, 'Bulk used')).toBeVisible();
});

test('deletes several redirects, and only with a session', async ({ page, context }) => {
	const session = await context.cookies();
	await sql`insert into cms.redirects ${sql(
		['/bulk-old-a', '/bulk-old-b', '/bulk-old-c'].map((from) => ({ from, to: '/about' }))
	)}`;
	await open(page, '/_/admin/redirects?search=bulk-old');

	await select(page, '/bulk-old-a').click();
	await expect(selectAll(page)).toHaveAttribute('aria-checked', 'mixed');
	await button(page, 'Clear selection').click();
	await expect(select(page, '/bulk-old-a')).not.toBeChecked();

	// Rows that someone can't see any more must not be deleted.
	await selectAll(page).click();
	await page.getByLabel('Search redirects').fill('bulk-old-');
	await expect(page).toHaveURL(/search=bulk-old-$/);
	await expect(button(page, 'New redirect')).toBeVisible();
	await expect(select(page, '/bulk-old-a')).not.toBeChecked();

	await select(page, '/bulk-old-a').click();
	await context.clearCookies();
	await run(page, 'Delete', 'Delete 1 redirect');
	await expect(page).toHaveURL('/_/admin/login');
	await context.addCookies(session);

	await open(page, '/_/admin/redirects?search=bulk-old');
	await expect(rows(page)).toHaveCount(3);
	await select(page, '/bulk-old-a').click();
	await select(page, '/bulk-old-c').click();
	await run(page, 'Delete', 'Delete 2 redirects');
	await expect(rows(page)).toHaveCount(1);
	await expect(row(page, '/bulk-old-b')).toBeVisible();
});
