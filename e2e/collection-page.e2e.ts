import { expect, test, type Page } from '@playwright/test';

async function movePage(page: Page, from: string, to: string) {
	await page.goto(`/_/admin/pages?search=${encodeURIComponent(from)}`, {
		waitUntil: 'networkidle'
	});
	await page.getByRole('link', { name: from, exact: true }).click();
	await page.getByRole('button', { name: 'Settings', exact: true }).click();
	await page.getByRole('dialog').getByLabel('Path').fill(to);
	await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
	await page.getByRole('button', { name: 'Create redirect' }).click();
	await expect(page.getByText('Redirect created')).toBeVisible();
}

test('moves all items with their page, and redirects each of them', async ({ page, request }) => {
	const open = async (path: string) => {
		const response = await request.get(path, { maxRedirects: 0 });
		return [response.status(), response.headers().location];
	};

	await movePage(page, '/posts/[slug]', '/news/[slug]');
	expect(await open('/news/blocks')).toEqual([200, undefined]);
	expect(await open('/posts/blocks')).toEqual([301, '/news/blocks']);
	expect(await open('/posts')).toEqual([200, undefined]);
	expect(await (await request.get('/posts')).text()).toContain('href="/news/collections"');

	await movePage(page, '/news/[slug]', '/posts/[slug]');
	expect(await open('/posts/blocks')).toEqual([200, undefined]);
	expect(await open('/news/blocks')).toEqual([301, '/posts/blocks']);
});

test('redirects items to an address with their relations', async ({ page, request }) => {
	const open = async (path: string) => {
		const response = await request.get(path, { maxRedirects: 0 });
		return [response.status(), response.headers().location];
	};
	const nested = '/lessons/[topic.section]/[topic]/[slug]';

	await movePage(page, nested, '/lessons/[slug]');
	expect(await open('/lessons/first-page')).toEqual([200, undefined]);
	expect(await open('/lessons/basics/writing/first-page')).toEqual([301, '/lessons/first-page']);

	// The old address doesn't say what the topic is.
	await movePage(page, '/lessons/[slug]', nested);
	expect(await open('/lessons/basics/writing/first-page')).toEqual([200, undefined]);
	expect(await open('/lessons/first-page')).toEqual([301, '/lessons/basics/writing/first-page']);
	expect((await open('/lessons/missing'))[0]).toBe(404);
});

test('connects the fields of a block to the item', async ({ page }) => {
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	const article = page.getByRole('region', { name: 'Article', exact: true });
	const texts = async (path: string) => {
		await page.goto(path, { waitUntil: 'networkidle' });
		return page.locator('[data-slot="article"]').last().innerText();
	};
	const openEditor = async () => {
		await page.goto(`/_/admin/pages?search=${encodeURIComponent('[slug]')}`, {
			waitUntil: 'networkidle'
		});
		await page.getByRole('link', { name: '/posts/[slug]', exact: true }).click();
		await expect(page.getByRole('navigation', { name: 'Blocks' })).toBeVisible();
	};
	const publish = async () => {
		await button('Save').click();
		await expect(page.getByText('Draft saved').last()).toBeVisible();
		await expect(page.getByText('Unsaved changes')).toBeHidden();
		await button('Publish').click();
		await button('Publish page').click();
		await expect(page.getByText('is live')).toBeVisible();
	};

	await openEditor();
	await button('Add block').click();
	await page.getByRole('option', { name: 'Article', exact: true }).click();
	// Fields with the same name are connected from the start. The body is required, but filled in.
	const title = article.getByRole('group', { name: 'Title', exact: true });
	await expect(title).toContainText('Post Title');
	await expect(article.getByRole('group', { name: 'Body', exact: true })).toContainText(
		'Post Body'
	);
	await expect(button('Share Article')).toBeHidden();
	await publish();
	expect(await texts('/posts/blocks')).toContain('Blocks are page sections');
	expect(await texts('/posts/media')).toContain('Images in every size');

	await openEditor();
	await page
		.getByRole('navigation', { name: 'Blocks' })
		.getByText('Shows each post')
		.last()
		.click();
	await button('Disconnect Title').click();
	await article.getByRole('textbox', { name: 'Title', exact: true }).fill('For every post');
	await publish();
	expect(await texts('/posts/blocks')).toContain('For every post');
	expect(await texts('/posts/media')).toContain('Uploads are converted');

	await openEditor();
	await page.getByRole('navigation', { name: 'Blocks' }).getByText('For every post').click();
	await button('Connect Title').click();
	await page.getByRole('menuitem', { name: 'Excerpt' }).click();
	await expect(title).toContainText('Post Excerpt');
	// A date is shown as text in the format that is chosen.
	await button('Disconnect Title').click();
	await button('Connect Title').click();
	await page.getByRole('menuitem', { name: 'Date', exact: true }).click();
	await title.getByRole('combobox', { name: 'Format' }).click();
	await page.getByRole('option', { name: 'January 2026' }).click();
	await publish();
	expect(await texts('/posts/blocks')).toContain('January 2026');
	expect(await texts('/posts/layouts')).toContain('February 2026');

	await openEditor();
	await page
		.getByRole('navigation', { name: 'Blocks' })
		.getByText('Shows each post')
		.last()
		.click();
	await button('Disconnect Title').click();
	await button('Connect Title').click();
	await page.getByRole('menuitem', { name: 'Excerpt' }).click();
	await publish();
	const shown = await texts('/posts/blocks');
	expect(shown).not.toContain('For every post');
	expect(shown.split('Each block is a list of fields')).toHaveLength(3);
});
