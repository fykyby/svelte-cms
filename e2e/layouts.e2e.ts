import { expect, test, type Page } from '@playwright/test';
import { drag } from './drag.js';
import { typeLink } from './link.js';

// These change the header and footer of every page, so they run one by one after the other tests.
test.describe.configure({ mode: 'serial' });

const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });
const publish = (page: Page) => page.getByRole('button', { name: 'Publish', exact: true });
const status = (page: Page, text: string) => page.getByText(text, { exact: true });

async function publishLayout(page: Page) {
	await publish(page).click();
	await page.getByRole('button', { name: 'Publish layout' }).click();
}

async function openLayout(page: Page) {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: 'Layouts' }).click();
	await page.getByRole('link', { name: 'Main' }).click();
	await expect(page.getByRole('heading', { name: 'Layout: Main', level: 1 })).toBeVisible();
}

test('only the form scrolls, and the buttons stay in view', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 520 });
	await openLayout(page);
	await page.getByLabel('Copyright').scrollIntoViewIfNeeded();
	await expect(page.getByLabel('Site name')).not.toBeInViewport();
	await expect(save(page)).toBeInViewport({ ratio: 1 });
	expect(
		await page.evaluate(
			() => document.documentElement.scrollHeight - document.documentElement.clientHeight
		)
	).toBe(0);
	const panel = await page.getByRole('region', { name: 'Main' }).boundingBox();
	expect((panel?.y ?? 0) + (panel?.height ?? 0)).toBe(520 - 24);
});

test('changes the header and footer of every page', async ({ page, request }) => {
	const html = async (path: string) => (await request.get(path)).text();
	await openLayout(page);
	await expect(status(page, 'Published')).toBeVisible();
	await expect(save(page)).toBeDisabled();
	await expect(publish(page)).toBeDisabled();

	await page.getByLabel('Site name').fill('Renamed site');
	await page.getByLabel('Copyright').fill('Renamed copyright');
	await expect(status(page, 'Unsaved changes')).toBeVisible();
	await expect(publish(page)).toBeDisabled();
	await save(page).click();
	await expect(status(page, 'Unpublished changes')).toBeVisible();
	await publish(page).click();
	const question = page.getByRole('alertdialog', { name: 'Publish Main?' });
	await expect(question).toContainText('every live page that uses the layout');
	await question.getByRole('button', { name: 'Cancel' }).click();
	expect(await html('/')).not.toContain('Renamed');

	await publishLayout(page);
	await expect(status(page, 'Published')).toBeVisible();
	for (const path of ['/', '/about']) {
		expect(await html(path)).toContain('Renamed site');
		expect(await html(path)).toContain('Renamed copyright');
	}
	expect(await html('/about')).toContain('<title>About - Renamed site</title>');

	await page.getByRole('link', { name: 'Back to layouts' }).click();
	await expect(page.getByRole('row').filter({ hasText: 'Main' })).toContainText('Published');
});

test('previews the draft on a page that uses the layout', async ({ page, request }) => {
	await openLayout(page);
	const siteName = page.getByLabel('Site name');
	const before = await siteName.inputValue();
	await siteName.fill('Previewed site');
	await expect(page.getByRole('button', { name: 'Preview', exact: true })).toBeDisabled();
	await save(page).click();
	await expect(status(page, 'Unpublished changes')).toBeVisible();

	const opened = page.waitForEvent('popup');
	await page.getByRole('link', { name: 'Preview', exact: true }).click();
	const tab = await opened;
	await expect(tab).toHaveURL('/_/preview');
	await expect(tab.getByRole('banner')).toContainText('Previewed site');
	expect(await (await request.get('/')).text()).not.toContain('Previewed site');
	await tab.close();

	await siteName.fill(before);
	await save(page).click();
	await expect(status(page, 'Published')).toBeVisible();
});

test('reorders links inside a footer column', async ({ page }) => {
	await openLayout(page);
	const columns = page.getByRole('group', { name: 'Footer columns', exact: true });
	await columns.getByRole('button', { name: 'Pages', exact: true }).click();
	const links = columns.getByRole('group', { name: 'Links', exact: true });
	await expect(links.getByRole('listitem')).toContainText(['Home', 'Posts', 'Contact', 'About']);

	await drag(page, links.getByRole('listitem').nth(1), links.getByRole('listitem').nth(0));
	await expect(links.getByRole('listitem')).toContainText(['Posts', 'Home', 'Contact', 'About']);

	// A mistake deep inside can be saved. It is shown and gets the focus before publishing.
	await links.getByRole('button', { name: 'Add to Links' }).click();
	const added = links.getByRole('listitem').nth(4);
	await added.getByLabel('Label').fill('Write us');
	await save(page).click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await expect(page.getByText('This field is required')).toBeHidden();
	await publish(page).click();
	await expect(page.getByRole('alertdialog')).toBeHidden();
	await expect(page.getByText('This field is required')).toHaveCount(1);
	await expect(added.getByRole('button', { name: 'Choose page for Link' })).toBeFocused();
	await typeLink(added, 'mailto:hello@example.test');

	await save(page).click();
	await expect(save(page)).toBeDisabled();
	await expect(status(page, 'Unpublished changes')).toBeVisible();
	await page.reload();
	await page.waitForLoadState('networkidle');
	await columns.getByRole('button', { name: 'Pages', exact: true }).click();
	await expect(links.getByRole('listitem')).toContainText([
		'Posts',
		'Home',
		'Contact',
		'About',
		'Write us'
	]);

	await publishLayout(page);
	await expect(status(page, 'Published')).toBeVisible();
	await page.goto('/about');
	await expect(page.getByRole('contentinfo').getByRole('link')).toContainText([
		'Posts',
		'Home',
		'Contact',
		'About',
		'Write us'
	]);
});

test('protects unsaved changes and refuses visitors', async ({ page, context }) => {
	const session = await context.cookies();
	await openLayout(page);
	await page.getByLabel('Site name').fill('Precious');

	await page.getByRole('link', { name: 'Pages' }).click();
	await page.getByRole('button', { name: 'Stay here' }).click();

	await context.clearCookies();
	await save(page).click();
	await expect(page.getByText("You're logged out")).toBeVisible();
	await expect(page.getByText('Draft saved')).toBeHidden();
	await page.getByRole('button', { name: 'Stay here' }).click();
	await expect(page.getByLabel('Site name')).toHaveValue('Precious');

	await context.addCookies(session);
	await save(page).click();
	await expect(page.getByText('Draft saved')).toBeVisible();

	await context.clearCookies();
	await publishLayout(page);
	await expect(page).toHaveURL('/_/admin/login');
	expect(await (await page.request.get('/')).text()).not.toContain('Precious');

	for (const path of ['/_/admin/layouts', '/_/admin/layouts/main']) {
		await page.goto(path);
		await expect(page).toHaveURL('/_/admin/login');
	}

	await context.addCookies(session);
	await page.goto('/_/admin/layouts/missing');
	await expect(page.getByText('Layout not found')).toBeVisible();
});
