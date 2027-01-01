import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { typeLink } from './link.js';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const offer = (page: Page) => page.getByRole('dialog', { name: 'Redirect the old path?' });

async function createPage(page: Page, title: string, path: string) {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await button(page, 'New page').click();
	await page.getByLabel('Title').fill(title);
	await page.getByLabel('Path').fill(path);
	await button(page, 'Create page').click();
	await expect(page.getByRole('heading', { name: `Page: ${path}` })).toBeVisible();
}

async function publish(page: Page) {
	await button(page, 'Publish').click();
	await button(page, 'Publish page').click();
	await expect(page.getByText('Published', { exact: true })).toBeVisible();
}

test('shows how a page looks in search results', async ({ page }) => {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await button(page, 'New page').click();
	const preview = page.getByRole('region', { name: 'Search result preview' });
	await expect(preview).toContainText('No title yet');

	await page.getByLabel('Path').fill('/seo-preview/deep');
	await page.getByLabel('Title').fill('A page');
	await expect(preview).toContainText('localhost:4173 › seo-preview › deep');
	// As the layout writes it.
	await expect(preview).toContainText('A page - ');
	await expect(preview).toContainText('Without a description');

	await page.getByLabel('Description').fill('word '.repeat(40));
	await expect(preview).toContainText('Description: 199 of about 160 characters, may be cut off');
	await expect(preview).toContainText('word …');

	await page.getByRole('switch', { name: 'Show in search engines' }).click();
	await expect(preview).toBeHidden();
});

test('shows how a shared link looks', async ({ page }) => {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await button(page, 'New page').click();
	const preview = page.getByRole('region', { name: 'Shared link preview' });
	await expect(preview).toContainText('No title yet');
	await page.getByLabel('Title').fill('To share');
	await page.getByLabel('Description').fill('Worth a look.');
	await expect(preview).toContainText('To share');
	await expect(preview).toContainText('Worth a look.');
});

test('has a checklist for the launch', async ({ page }) => {
	await page.goto('/_/admin/settings', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: /^Launch checklist \(\d+ to do\)$/ }).click();
	const dialog = page.getByRole('dialog', { name: 'Launch Checklist' });
	await expect(dialog).toContainText('http://localhost:4173, which only works on a computer');
	await expect(dialog).toContainText('It is live');
	// What isn't in the site settings has a link.
	await dialog.getByRole('link', { name: 'SEO Settings' }).first().click();
	await expect(page).toHaveURL('/_/admin/seo/settings');
});

test('lists what could be better, with links to the editors', async ({ page }) => {
	await createPage(page, 'Unfinished', '/0-seo-check');
	const row = page.getByRole('row').filter({ hasText: '/0-seo-check' });
	const openCheck = async () => {
		await page.getByRole('link', { name: 'SEO Check' }).click();
		await expect(page.getByRole('heading', { name: 'SEO Check', level: 1 })).toBeVisible();
		await expect(page.getByRole('table')).toBeVisible();
	};
	await openCheck();
	await expect(row).toBeHidden();

	await page.goBack();
	await publish(page);
	await openCheck();
	const problems = row.getByRole('cell').last();
	await expect(problems).toContainText('No description');
	await expect(problems).toContainText('Nothing on the site links to it');

	await button(page, 'Problem').click();
	await page.getByRole('menuitemradio', { name: 'Not linked' }).click();
	await expect(page).toHaveURL('/_/admin/seo?problem=unlinked');
	await expect(row).toBeVisible();

	await row.getByRole('link').click();
	await button(page, 'Settings').click();
	await page.getByLabel('Description').fill('What this page is about.');
	await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('dialog')).toBeHidden();
	await publish(page);
	await openCheck();
	await expect(problems).not.toContainText('No description');
});

test('opens the pages to check their headings', async ({ page }) => {
	// Without a block, it only has the header and footer of the layout.
	await createPage(page, 'No headings', '/0-seo-headings');
	await publish(page);
	await page.goto('/_/admin/seo', { waitUntil: 'networkidle' });
	// Nobody has to ask for it.
	const row = page.getByRole('row').filter({ hasText: '/0-seo-headings' });
	await expect(row).toContainText('No main heading (H1)', { timeout: 20_000 });
	await expect(page.getByText('Reading the pages')).toBeHidden({ timeout: 20_000 });
	await expect(page.getByText("doesn't open")).toHaveCount(0);
	await expect(page.getByText("aren't checked. At most")).toBeHidden();

	await button(page, 'Problem').click();
	await page.getByRole('menuitemradio', { name: /^Headings/ }).click();
	await expect(page).toHaveURL('/_/admin/seo?problem=headings');
	await expect(row).toBeVisible();
	// The home page has a hero with an H1.
	await expect(page.getByRole('link', { name: '/', exact: true })).toBeHidden();
});

test('finds pages that are hard to read, or lack their phrase', async ({ page }) => {
	await createPage(page, 'Our bakery', '/0-seo-text');
	await button(page, 'Add block').click();
	await page.getByRole('option', { name: 'Hero', exact: true }).click();
	const hero = page.getByRole('region', { name: 'Hero', exact: true });
	await hero.getByLabel('Title').fill('Fresh bread');
	await hero.getByLabel('Description').fill(`We ${'quite '.repeat(30)}bake.`);
	await button(page, 'Save').click();
	await expect(button(page, 'Save')).toBeDisabled();
	await publish(page);

	await page.goto('/_/admin/seo?problem=readability', { waitUntil: 'networkidle' });
	const row = page.getByRole('row').filter({ hasText: '/0-seo-text' });
	await expect(row).toContainText('1 sentence with more than 25 words', { timeout: 20_000 });
	await row.getByRole('link', { name: 'Show in the editor' }).click();
	const panel = page.getByRole('region', { name: 'SEO', exact: true });
	await expect(panel).toContainText('1 sentence with more than 25 words');
	await panel.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('dialog').getByLabel('Main phrase').fill('rye bread');
	await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
	await expect(panel).toContainText('Not in the title');

	await page.goto('/_/admin/seo?problem=phrases', { waitUntil: 'networkidle' });
	await expect(row).toContainText("“rye bread” isn't in the title", { timeout: 20_000 });
});

test('lists redirects that lead nowhere, with a link to them', async ({ page }) => {
	await page.goto('/_/admin/redirects', { waitUntil: 'networkidle' });
	await button(page, 'New redirect').click();
	await page.getByLabel('From').fill('/0-seo-old');
	await page.getByLabel('To', { exact: true }).fill('/0-seo-nowhere');
	await page.getByRole('dialog').getByRole('button', { name: 'Create redirect' }).click();
	await expect(page.getByRole('dialog')).toBeHidden();

	await page.goto('/_/admin/seo?problem=redirects', { waitUntil: 'networkidle' });
	const row = page.getByRole('row').filter({ hasText: '/0-seo-old' });
	await expect(row).toContainText('Leads nowhere: /0-seo-nowhere');
	await expect(row).toContainText('Redirect to /0-seo-nowhere');
	await row.getByRole('link').click();
	await expect(page).toHaveURL('/_/admin/redirects?search=%2F0-seo-old');
	await expect(page.getByRole('row').filter({ hasText: '/0-seo-old' })).toBeVisible();
});

test('finds typed links that lead nowhere', async ({ page }) => {
	await createPage(page, 'Broken link', '/0-seo-broken');
	await button(page, 'Add block').click();
	await page.getByRole('option', { name: 'Hero', exact: true }).click();
	const hero = page.getByRole('region', { name: 'Hero', exact: true });
	await hero.getByLabel('Title').fill('With a link');
	await hero.getByRole('button', { name: 'Add to Buttons' }).click();
	await hero.getByLabel('Label').fill('Follow me');
	await typeLink(hero, '/0-seo-not-there');
	await button(page, 'Save').click();
	await expect(button(page, 'Save')).toBeDisabled();
	await publish(page);

	await page.goto('/_/admin/seo?problem=links', { waitUntil: 'networkidle' });
	const row = page.getByRole('row').filter({ hasText: '/0-seo-broken' });
	await expect(row).toContainText('Links that lead nowhere: /0-seo-not-there');
});

test('offers a redirect when a live page goes away', async ({ page, request }) => {
	const open = async (path: string) => {
		const response = await request.get(path, { maxRedirects: 0 });
		return [response.status(), response.headers().location];
	};
	await createPage(page, 'Leaving', '/seo-leaving');
	await publish(page);

	await button(page, 'Unpublish').click();
	await button(page, 'Unpublish page').click();
	await expect(offer(page)).toContainText('/seo-leaving');
	await offer(page).getByRole('button', { name: 'Create redirect' }).click();
	await expect(offer(page)).toContainText('Enter where it goes');
	await offer(page).getByLabel('To').fill('/seo-leaving');
	await offer(page).getByRole('button', { name: 'Create redirect' }).click();
	await expect(offer(page).getByRole('alert')).toContainText('must lead to a different path');
	await offer(page).getByLabel('To').fill('/about');
	await offer(page).getByRole('button', { name: 'Create redirect' }).click();
	await expect(offer(page)).toBeHidden();
	expect(await open('/seo-leaving')).toEqual([302, '/about']);

	// Back again, and gone for good. It has a redirect already.
	await publish(page);
	expect((await open('/seo-leaving'))[0]).toBe(200);
	await button(page, 'Delete').click();
	await button(page, 'Delete page').click();
	await expect(page).toHaveURL('/_/admin/pages');
	await expect(offer(page)).toBeHidden();
	expect(await open('/seo-leaving')).toEqual([302, '/about']);

	await createPage(page, 'Gone', '/seo-gone');
	await publish(page);
	await button(page, 'Delete').click();
	await button(page, 'Delete page').click();
	await offer(page).getByRole('button', { name: 'Mark as gone' }).click();
	await expect(page).toHaveURL('/_/admin/pages');
	expect(await open('/seo-gone')).toEqual([410, undefined]);

	// It can lead somewhere after all.
	await page.goto('/_/admin/redirects?search=/seo-gone', { waitUntil: 'networkidle' });
	const row = page.getByRole('row').filter({ hasText: '/seo-gone' });
	await expect(row).toContainText('Gone');
	await button(page, 'Actions for /seo-gone').click();
	await page.getByRole('menuitem', { name: 'Edit' }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByRole('radio', { name: 'Gone' })).toBeChecked();
	await expect(dialog.getByLabel('To', { exact: true })).toBeHidden();
	await dialog.getByRole('radio', { name: 'Permanent' }).click();
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog).toContainText('Enter where it goes');
	await dialog.getByLabel('To', { exact: true }).fill('/about');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog).toBeHidden();
	expect(await open('/seo-gone')).toEqual([301, '/about']);

	await createPage(page, 'Leaving too', '/seo-leaving-too');
	await publish(page);
	await button(page, 'Delete').click();
	await button(page, 'Delete page').click();
	await offer(page).getByLabel('To').fill('/about');
	await offer(page).getByRole('button', { name: 'Create redirect' }).click();
	await expect(page).toHaveURL('/_/admin/pages');
	expect(await open('/seo-leaving-too')).toEqual([301, '/about']);
});

test('edits titles and descriptions of several pages', async ({ page, request }) => {
	await createPage(page, 'Many one', '/many-one');
	await publish(page);
	await createPage(page, 'Many two', '/many-two');
	await page.goto('/_/admin/pages?search=/many-', { waitUntil: 'networkidle' });
	await page.getByRole('checkbox', { name: 'Select /many-one' }).click();
	await page.getByRole('checkbox', { name: 'Select /many-two' }).click();
	await button(page, 'Edit titles and descriptions').click();
	const dialog = page.getByRole('dialog');
	const one = dialog.getByRole('group', { name: '/many-one' });
	const save = dialog.getByRole('button', { name: 'Save' });
	await expect(save).toBeDisabled();
	await one.getByLabel('Title').fill('');
	await save.click();
	await expect(one).toContainText('Enter a title');
	await one.getByLabel('Title').fill('First of many');
	await one.getByLabel('Description').fill('Says what it is.');
	await dialog.getByRole('group', { name: '/many-two' }).getByLabel('Title').fill('Second');
	await expect(dialog.getByRole('status')).toHaveText('2 changed');
	await dialog.getByRole('switch', { name: 'Also change what visitors see now' }).click();
	await save.click();
	await expect(dialog).toBeHidden();
	await expect(page.getByRole('row').filter({ hasText: '/many-one' })).toContainText('Published');
	await expect(page.getByRole('row').filter({ hasText: '/many-two' })).toContainText('Second');
	const html = await (await request.get('/many-one')).text();
	expect(html).toContain('<title>First of many');
	expect(html).toContain('content="Says what it is."');

	// The check offers it for the pages that it lists.
	await page.goto('/_/admin/seo?problem=description', { waitUntil: 'networkidle' });
	await button(page, 'Edit titles and descriptions').click();
	await expect(dialog.getByRole('group').first()).toBeVisible();
});

test('puts a description live that was only saved in the draft', async ({ page }) => {
	await createPage(page, 'Waiting', '/0-seo-waiting');
	await publish(page);
	await button(page, 'Settings').click();
	await page.getByLabel('Description').fill('Only in the draft.');
	await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('dialog')).toBeHidden();

	await page.goto('/_/admin/seo?problem=description', { waitUntil: 'networkidle' });
	const row = page.getByRole('row').filter({ hasText: '/0-seo-waiting' });
	await expect(row).toContainText('No description');
	await expect(row).toContainText('Has unpublished changes');
	await button(page, 'Edit titles and descriptions').click();
	const dialog = page.getByRole('dialog');
	// Live pages are checked, so they are what it changes.
	await expect(dialog).toContainText('Visitors see them at once');
	await expect(dialog.getByRole('switch')).toBeHidden();
	const group = dialog.getByRole('group', { name: '/0-seo-waiting' });
	await expect(group).toContainText('not published');
	await group.getByRole('button', { name: 'Put live' }).click();
	await expect(group).toContainText('Goes live once you save');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog).toBeHidden();
	await expect(row).toBeHidden();
});

test('checks the drafts, and changes only these', async ({ page, request }) => {
	await createPage(page, 'In the drafts', '/0-seo-drafts');
	await publish(page);
	await createPage(page, 'Never live', '/0-seo-never-live');

	await page.goto('/_/admin/seo?problem=description', { waitUntil: 'networkidle' });
	const row = page.getByRole('row').filter({ hasText: '/0-seo-drafts' });
	const unpublished = page.getByRole('row').filter({ hasText: '/0-seo-never-live' });
	await expect(row).toBeVisible();
	await expect(unpublished).toBeHidden();
	await page.getByRole('radio', { name: 'Drafts' }).click();
	await expect(page).toHaveURL('/_/admin/seo?version=drafts&problem=description');
	await expect(unpublished).toContainText('No description');
	// Their previews are opened.
	await expect(unpublished).toContainText('No main heading (H1)', { timeout: 30_000 });

	await button(page, 'Edit titles and descriptions').click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toContainText('Only the drafts change');
	await expect(dialog.getByRole('switch')).toBeHidden();
	await dialog
		.getByRole('group', { name: '/0-seo-drafts' })
		.getByLabel('Description')
		.fill('Waits in the draft.');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog).toBeHidden();
	await expect(row).toBeHidden();
	expect(await (await request.get('/0-seo-drafts')).text()).not.toContain('Waits in the draft.');

	await page.getByRole('radio', { name: 'Live' }).click();
	await expect(row).toContainText('Has unpublished changes');
});

test('adds the alt texts that are missing', async ({ page }) => {
	const buffer = await sharp({
		create: { width: 40, height: 40, channels: 3, background: '#336699' }
	})
		.png()
		.toBuffer();
	await page.goto('/_/admin/media', { waitUntil: 'networkidle' });
	await button(page, 'Upload files').click();
	await page
		.getByLabel(/Drop files here/)
		.setInputFiles(
			['needs-alt.png', 'needs-none.png'].map((name) => ({ name, mimeType: 'image/png', buffer }))
		);
	await expect(page.getByRole('dialog')).toBeHidden();
	await button(page, 'Add alt texts').click();
	const dialog = page.getByRole('dialog', { name: 'Images without alt text' });
	const first = dialog.getByRole('group', { name: 'needs-alt' });
	const second = dialog.getByRole('group', { name: 'needs-none' });
	await first.getByLabel('Alt text').fill('A blue square');
	await second.getByRole('switch', { name: 'Only decoration' }).click();
	await expect(dialog.getByRole('status')).toContainText('2 of');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(first).toBeHidden();
	await expect(second).toBeHidden();
	await page.goto('/_/admin/media', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'needs-alt', exact: true }).click();
	await expect(page.getByRole('dialog').getByLabel('Alt text')).toHaveValue('A blue square');
});
