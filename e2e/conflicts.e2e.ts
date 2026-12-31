import { expect, test, type Page } from '@playwright/test';

/** The form of the selected block. */
const form = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Someone else changed this too' });

async function save(page: Page) {
	await button(page, 'Save').click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await expect(button(page, 'Save')).toBeDisabled();
	// It is also disabled while saving, and the message can be from the save before.
	await expect(button(page, 'Save')).not.toHaveAttribute('aria-busy');
}

async function addBlock(page: Page, name: string, title: string) {
	await button(page, 'Add block').click();
	await page.getByRole('option', { name, exact: true }).click();
	await form(page, name).getByLabel('Title').fill(title);
}

/** Creates a page with a hero and a call to action, and opens its editor in a second tab. */
async function openTwice(page: Page, path: string): Promise<Page> {
	await page.goto('/_/admin', { waitUntil: 'networkidle' });
	await button(page, 'New page').click();
	await page.getByLabel('Title').fill('Conflict');
	await page.getByLabel('Path').fill(path);
	await button(page, 'Create page').click();
	await expect(page.getByRole('heading', { name: `Page: ${path}`, level: 1 })).toBeVisible();
	await addBlock(page, 'Hero', 'First');
	await addBlock(page, 'Call to action', 'Second');
	await save(page);
	return openAgain(page);
}

async function openAgain(page: Page): Promise<Page> {
	const other = await page.context().newPage();
	await other.goto(page.url(), { waitUntil: 'networkidle' });
	return other;
}

async function editBlock(page: Page, name: string, from: string, to: string) {
	await page
		.getByRole('navigation', { name: 'Blocks' })
		.getByRole('button', { name: from })
		.click();
	await form(page, name).getByLabel('Title').fill(to);
}

test('combines blocks that two editors changed', async ({ page }) => {
	const other = await openTwice(page, '/conflict-combined');
	await editBlock(other, 'Hero', 'First', 'First of the other');
	await save(other);

	await editBlock(page, 'Call to action', 'Second', 'Second of mine');
	await button(page, 'Save').click();
	await expect(page.getByText('Someone else saved changes too')).toBeVisible();
	const list = page.getByRole('navigation', { name: 'Blocks' });
	await expect(list).toContainText('First of the other');
	await expect(list).toContainText('Second of mine');

	await button(page, 'Save').click();
	await expect(button(page, 'Save')).toBeDisabled();
	await page.reload({ waitUntil: 'networkidle' });
	await expect(list).toContainText('First of the other');
	await expect(list).toContainText('Second of mine');
});

test('asks which version of a block to keep', async ({ page }) => {
	const other = await openTwice(page, '/conflict-asked');
	await editBlock(other, 'Hero', 'First', 'Theirs');
	await save(other);

	await editBlock(page, 'Hero', 'First', 'Mine');
	await button(page, 'Save').click();
	await expect(dialog(page)).toContainText('Title: Mine');
	await expect(dialog(page)).toContainText('Title: Theirs');

	// Without an answer, nothing is saved and nothing is lost.
	await button(page, 'Cancel').click();
	await expect(dialog(page)).toBeHidden();
	await expect(form(page, 'Hero').getByLabel('Title')).toHaveValue('Mine');
	await expect(button(page, 'Save')).toBeEnabled();

	await button(page, 'Save').click();
	await dialog(page).getByRole('radio', { name: 'Keep theirs' }).click();
	await button(page, 'Combine changes').click();
	await expect(form(page, 'Hero').getByLabel('Title')).toHaveValue('Theirs');
	await expect(button(page, 'Save')).toBeDisabled();
});

test('shows what someone else saved before it is published', async ({ page, request }) => {
	const other = await openTwice(page, '/conflict-published');
	await editBlock(page, 'Hero', 'First', 'Unseen');
	await save(page);

	const publish = async () => {
		await button(other, 'Publish').click();
		await button(other, 'Publish page').click();
	};
	await publish();
	await expect(other.getByText('Check them before you publish')).toBeVisible();
	await expect(form(other, 'Hero').getByLabel('Title')).toHaveValue('Unseen');
	expect((await request.get('/conflict-published')).status()).toBe(404);

	await publish();
	await expect(other.getByText('is live')).toBeVisible();
	expect(await (await request.get('/conflict-published')).text()).toContain('Unseen');
});

test('combines the fields of an item, rich text included', async ({ page }) => {
	await page.goto('/_/admin/collections/posts', { waitUntil: 'networkidle' });
	await button(page, 'New post').click();
	await page.getByRole('dialog').getByLabel('Title').fill('Conflicting post');
	await button(page, 'Create post').click();
	await expect(page.getByRole('heading', { name: 'Post: Conflicting post' })).toBeVisible();
	const other = await openAgain(page);
	const text = (tab: Page) => tab.getByRole('textbox', { name: 'Body' });

	await text(other).fill('Text of the other');
	await save(other);
	await page.getByLabel('Title').fill('Title of mine');
	await button(page, 'Save').click();
	await expect(text(page)).toContainText('Text of the other');
	await expect(page.getByLabel('Title')).toHaveValue('Title of mine');

	await save(page);
	await other.getByLabel('Title').fill('Title of the other');
	await button(other, 'Save').click();
	await expect(dialog(other)).toContainText('Title of mine');
	await button(other, 'Combine changes').click();
	await save(other);
	await page.reload({ waitUntil: 'networkidle' });
	await expect(page.getByLabel('Title')).toHaveValue('Title of the other');
});

test('says who else is there, and brings in what they saved', async ({ page }) => {
	const other = await openTwice(page, '/conflict-noticed');
	await expect(page.getByText('Open in another tab')).toBeVisible({ timeout: 15_000 });
	await editBlock(other, 'Hero', 'First', 'Noticed');
	await save(other);
	await expect(other.getByText('You saved changes in another tab')).toBeHidden();

	await editBlock(page, 'Call to action', 'Second', 'Not saved yet');
	await expect(page.getByText('You saved changes in another tab')).toBeVisible({
		timeout: 15_000
	});
	await button(page, 'Combine').click();
	const list = page.getByRole('navigation', { name: 'Blocks' });
	await expect(list).toContainText('Noticed');
	await expect(list).toContainText('Not saved yet');
	await expect(page.getByText('You saved changes in another tab')).toBeHidden();
	await save(page);
});

test('forgets an editor once it closes, and after a refresh', async ({ page }) => {
	const other = await openTwice(page, '/conflict-closed');
	const badge = page.getByText('Open in another tab');
	/** Resolves with the next answer about who else is there. */
	const nextCheck = () => page.waitForResponse(/watchDraft/);
	// Well before the 20 seconds after which it would be forgotten anyway.
	const soon = { timeout: 10_000 };
	await expect(badge).toBeVisible(soon);

	await other.getByRole('link', { name: 'Back to pages' }).click();
	await expect(badge).toBeHidden(soon);

	await other.goBack();
	await expect(badge).toBeVisible(soon);
	await other.close({ runBeforeUnload: true });
	await expect(badge).toBeHidden(soon);

	for (let time = 0; time < 3; time++) {
		const checked = nextCheck();
		await page.reload();
		await checked;
		await expect(page.getByRole('heading', { name: 'Page: /conflict-closed' })).toBeVisible();
		await expect(badge).toBeHidden();
	}
	await nextCheck();
	await expect(badge).toBeHidden();
});
