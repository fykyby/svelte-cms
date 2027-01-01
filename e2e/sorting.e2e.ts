import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { testDatabaseUrl } from './database.js';

const sql = postgres(testDatabaseUrl, { max: 1, onnotice: () => {} });

test.afterAll(() => sql.end());

const rows = (page: Page) => page.locator('tbody tr');
const heading = (page: Page, name: string) => page.getByRole('columnheader', { name, exact: true });
const open = (page: Page, path: string) => page.goto(path, { waitUntil: 'networkidle' });

async function sort(page: Page, name: string, direction: 'ascending' | 'descending' | 'none') {
	const head = heading(page, name);
	await head.getByRole('button').click();
	if (direction === 'none') await expect(head).not.toHaveAttribute('aria-sort');
	else await expect(head).toHaveAttribute('aria-sort', direction);
}

/** Sorts by a column, and checks the order of the rows in both directions. */
async function check(page: Page, name: string, ascending: string[], descending: string[]) {
	await sort(page, name, 'ascending');
	await expect(rows(page)).toContainText(ascending);
	await sort(page, name, 'descending');
	await expect(rows(page)).toContainText(descending);
}

test('sorts pages, and keeps the order in the address', async ({ page }) => {
	const draft = (title: string) => ({ title, description: '', layout: 'main', blocks: [] });
	await sql`insert into cms.pages ${sql([
		{ path: '/sorted-a', draft: draft('beta'), published: null },
		{ path: '/sorted-b', draft: draft('Gamma'), published: draft('Old') },
		{ path: '/sorted-c', draft: draft('Alpha'), published: draft('Alpha') }
	])}`;
	const [a, b, c] = ['/sorted-a', '/sorted-b', '/sorted-c'];
	await open(page, '/_/admin/pages?search=sorted-');
	await expect(heading(page, 'Path')).toHaveAttribute('aria-sort', 'ascending');
	await expect(rows(page)).toContainText([a, b, c]);

	await check(page, 'Title', [c, a, b], [b, a, c]);
	await expect(page).toHaveURL('/_/admin/pages?search=sorted-&sort=-title');
	await page.reload({ waitUntil: 'networkidle' });
	await expect(rows(page)).toContainText([b, a, c]);

	// Searching and the way back from the editor keep it.
	await page.getByLabel('Search pages').fill('sorted');
	await expect(page).toHaveURL('/_/admin/pages?search=sorted&sort=-title');
	await page.getByRole('link', { name: b, exact: true }).click();
	await page.getByRole('link', { name: 'Back to pages' }).click();
	await expect(rows(page)).toContainText([b, a, c]);

	await sort(page, 'Title', 'none');
	await expect(page).toHaveURL('/_/admin/pages?search=sorted');
	await expect(rows(page)).toContainText([a, b, c]);
	await check(page, 'Status', [a, b, c], [c, b, a]);
	for (const [index, path] of [b, c, a].entries()) {
		const date = new Date(Date.UTC(2026, 0, index + 1));
		await sql`update cms.pages set updated_at = ${date} where path = ${path}`;
	}
	await page.reload({ waitUntil: 'networkidle' });
	await check(page, 'Updated', [b, c, a], [a, c, b]);
	await open(page, '/_/admin/pages?search=sorted&sort=nonsense');
	await expect(rows(page)).toContainText([a, b, c]);
});

test('sorts items by the fields in their columns', async ({ page }) => {
	const add = async (collection: string, slug: string, data: postgres.JSONValue) => {
		const [item] = await sql`insert into cms.items ${sql({
			collection,
			slug,
			draft: { version: 1, data }
		})} returning id`;
		return String(item?.id);
	};
	const zebra = await add('categories', 'sorted-zebra', { name: 'Zebra' });
	const apple = await add('categories', 'sorted-apple', { name: 'apple' });
	const last = await add('tags', 'sorted-last', { name: 'Last' });
	const early = await add('tags', 'sorted-early', { name: 'Early' });
	const [one, two, three] = ['Sorted one', 'Sorted two', 'Sorted three'];
	await add('posts', 'sorted-1', {
		title: one,
		category: zebra,
		tags: [early, last],
		date: '2020-05-01',
		featured: true
	});
	await add('posts', 'sorted-3', { title: two, category: apple, tags: [last], date: '2021-01-01' });
	// Without values, it is always the last one.
	await add('posts', 'sorted-2', { title: three });

	await open(page, '/_/admin/collections/posts?search=sorted-');
	await expect(heading(page, 'Title')).not.toHaveAttribute('aria-sort');
	await expect(rows(page)).toContainText([three, two, one]);
	await check(page, 'Title', [one, three, two], [two, three, one]);
	await check(page, 'Category', [two, one, three], [one, two, three]);
	await check(page, 'Tags', [one, two, three], [two, one, three]);
	await check(page, 'Date', [one, two, three], [two, one, three]);

	await page.getByRole('button', { name: 'Columns' }).click();
	for (const name of ['Slug', 'Featured']) {
		await page.getByRole('menuitemcheckbox', { name }).click();
	}
	await page.keyboard.press('Escape');
	await check(page, 'Slug', [one, three, two], [two, three, one]);
	await check(page, 'Featured', [three, two, one], [one, three, two]);

	// Hiding the column takes its order with it.
	await page.getByRole('button', { name: 'Columns' }).click();
	await page.getByRole('menuitemcheckbox', { name: 'Featured' }).click();
	await expect(page).toHaveURL('/_/admin/collections/posts?search=sorted-');
	await expect(rows(page)).toContainText([three, two, one]);
});

test('sorts shared blocks and redirects', async ({ page }) => {
	const draft = (type: string) => ({ type, version: 1, data: { title: 'Sorted' } });
	const [first] = await sql`insert into cms.shared_blocks ${sql([
		{ name: 'Sorted a', draft: draft('hero') },
		{ name: 'Sorted b', draft: draft('cta') }
	])} returning id`;
	await sql`insert into cms.pages ${sql({
		path: '/has-shared-order',
		draft: {
			title: 'Order',
			description: '',
			layout: 'main',
			blocks: [{ id: crypto.randomUUID(), shared: String(first?.id) }]
		}
	})}`;
	await open(page, '/_/admin/shared-blocks?search=Sorted');
	await expect(rows(page)).toContainText(['Sorted a', 'Sorted b']);
	// By what it is called, such as "Call to action".
	await check(page, 'Block', ['Sorted b', 'Sorted a'], ['Sorted a', 'Sorted b']);
	await check(page, 'Pages', ['Sorted b', 'Sorted a'], ['Sorted a', 'Sorted b']);
	await sort(page, 'Name', 'ascending');
	await sort(page, 'Name', 'descending');
	await expect(rows(page)).toContainText(['Sorted b', 'Sorted a']);

	await sql`insert into cms.redirects ${sql([
		{ from: '/sorted-old-a', to: '/z', permanent: false },
		{ from: '/sorted-old-b', to: '/about', permanent: true }
	])}`;
	const [a, b] = ['/sorted-old-a', '/sorted-old-b'];
	await open(page, '/_/admin/redirects?search=sorted-old');
	await check(page, 'To', [b, a], [a, b]);
	await check(page, 'Type', [b, a], [a, b]);
});

/** Keeps the results of what comes next from loading, until the returned function is called. */
async function holdResults(page: Page) {
	let release = () => {};
	const released = new Promise<void>((resolve) => (release = resolve));
	await page.route(/\/remote\//, async (route) => {
		await released;
		await route.continue();
	});
	return release;
}

test('links keep a search whose results are still loading', async ({ page }) => {
	const lists = [
		{ path: '/_/admin/pages', label: 'Search pages', row: '/about', from: 'abou', to: '/about' },
		{
			path: '/_/admin/collections/posts',
			label: 'Search Posts',
			row: 'Old links keep working',
			from: 'old links',
			to: 'old links keep'
		}
	];
	for (const { path, label, row, from, to } of lists) {
		await test.step(path, async () => {
			await open(page, `${path}?search=${encodeURIComponent(from)}`);
			const release = await holdResults(page);
			const search = `?search=${encodeURIComponent(to)}`;
			await page.getByLabel(label).fill(to);
			await expect(page).toHaveURL(path + search);

			const link = page.getByRole('link', { name: row, exact: true });
			const href = async () => (await link.getAttribute('href')) ?? '';
			await expect.poll(href).toContain(search);

			// The headings are buttons, which have to keep it, too.
			await heading(page, 'Title').getByRole('button').click();
			await expect(page).toHaveURL(`${path}${search}&sort=title`);
			await expect.poll(href).toContain(`${search}&sort=title`);

			release();
			await expect(heading(page, 'Title')).toHaveAttribute('aria-sort', 'ascending');
			await expect.poll(href).toContain(`${search}&sort=title`);
			await page.unroute(/\/remote\//);
		});
	}
});

test('sorts and filters the media library', async ({ page }) => {
	const image = { type: 'image/webp', width: 4, height: 3, widths: [4] };
	const file = (name: string) => ({ type: 'application/octet-stream', key_name: name });
	const [used, , , , , nameless] = await Promise.all(
		[
			{ name: 'shelf b photo', size: 300, alt: 'A shelf', ...image },
			{ name: 'shelf A photo', size: 200, alt: '', ...image },
			{ name: 'shelf c drawing', size: 50, ...file('c.svg') },
			{ name: 'shelf d report', size: 900, ...file('d.PDF') },
			{ name: 'shelf e letter', size: 10, ...file('e.docx') },
			// Its name is an extension, but it has none.
			{ name: 'shelf f nameless', size: 20, ...file('zip') }
		].map(async (values, index) => {
			const row = {
				folder: crypto.randomUUID(),
				created_at: new Date(Date.UTC(2020, 0, index + 1)),
				...values
			};
			const [saved] = await sql`insert into cms.media ${sql(row)} returning id`;
			return String(saved?.id);
		})
	);
	const block = (image: string) => ({ type: 'hero', version: 1, data: { title: 'Shelf', image } });
	const content = (image: string) => ({
		title: 'Shelf',
		description: '',
		layout: 'main',
		blocks: [block(image)]
	});
	// One only in a draft, and one only in what is live.
	await sql`insert into cms.pages ${sql({
		path: '/shelf',
		draft: content(used ?? ''),
		published: content(nameless ?? '')
	})}`;

	const names = page.getByRole('list', { name: 'Library' }).locator('button[aria-label^=shelf]');
	const expectFiles = (...letters: string[]) =>
		expect(names).toHaveText(letters.map((letter) => new RegExp(`shelf ${letter} `)));
	const choose = async (menu: string | RegExp, option: string) => {
		await page.getByRole('button', { name: menu }).click();
		await page.getByRole('menuitemradio', { name: option, exact: true }).click();
	};
	const clear = page.getByRole('button', { name: 'Clear filters' });

	await open(page, '/_/admin/media');
	await page.getByRole('searchbox').fill('shelf');
	await expectFiles('f', 'e', 'd', 'c', 'A', 'b');
	for (const [order, letters] of [
		['Oldest first', 'bAcdef'],
		['Name: A to Z', 'Abcdef'],
		['Name: Z to A', 'fedcbA'],
		['Largest first', 'dbAcfe'],
		['Smallest first', 'efcAbd']
	] as const) {
		await choose(/^Sort: /, order);
		await expectFiles(...letters);
	}

	await choose(/^Type/, 'Images');
	await expectFiles('c', 'A', 'b');
	await choose(/^Type/, 'PDFs');
	await expectFiles('d');
	await choose(/^Type/, 'Documents');
	await expectFiles('e');
	await choose(/^Type/, 'Other files');
	await expectFiles('f');
	await choose(/^Type/, 'Videos');
	await expect(page.getByText('No files found.')).toBeVisible();
	await clear.click();
	await expectFiles('e', 'f', 'c', 'A', 'b', 'd');

	await choose(/^Usage/, 'Used');
	await expectFiles('f', 'b');
	await choose(/^Usage/, 'Not used');
	await expectFiles('e', 'c', 'A', 'd');
	await choose(/^Alt text/, 'Missing');
	await expectFiles('A');
	await choose(/^Usage/, 'Any');
	await choose(/^Alt text/, 'Filled in');
	await expectFiles('b');

	// What was just uploaded is on the screen, whatever was chosen before.
	await page.getByRole('button', { name: 'Upload files' }).click();
	await page
		.getByLabel(/Drop files here/)
		.setInputFiles({ name: 'shelf g new.txt', mimeType: 'text/plain', buffer: Buffer.from('g') });
	await expectFiles('g', 'f', 'e', 'd', 'c', 'A', 'b');
	await expect(clear).toBeHidden();
	await expect(page.getByRole('button', { name: 'Sort: Newest first' })).toBeVisible();
});
