import { expect, test } from '@playwright/test';

test('shows the content of the site, and what to do next', async ({ page }) => {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'New page' }).click();
	await page.getByLabel('Title', { exact: true }).fill('On the dashboard');
	await page.getByLabel('Path').fill('/dashboard-draft');
	await page.getByRole('button', { name: 'Create page' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page: /dashboard-draft');

	await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
	await expect(page).toHaveURL('/_/admin');
	const main = page.getByRole('main');
	const latest = main.getByRole('listitem').filter({ hasText: '/dashboard-draft' });
	await expect(latest).toContainText('Draft');
	await latest.getByRole('link').click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page: /dashboard-draft');

	await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
	await main.getByRole('link', { name: /^Pages: \d+ drafts$/ }).click();
	await expect(page).toHaveURL('/_/admin/pages?status=draft');
	await expect(page.getByRole('link', { name: '/dashboard-draft', exact: true })).toBeVisible();

	await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
	await expect(main).toContainText('Launch Checklist');
	await main.getByRole('link', { name: 'Open check' }).click();
	await expect(page).toHaveURL('/_/admin/seo');
});

test('creates an item from the dashboard', async ({ page }) => {
	await page.goto('/_/admin', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'New item' }).click();
	await expect(page.getByRole('menuitem', { name: 'Message' })).toBeHidden();
	await page.getByRole('menuitem', { name: 'Tag', exact: true }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('textbox').first().fill('From the dashboard');
	await dialog.getByRole('button', { name: /^Create/ }).click();
	await expect(page).toHaveURL(/\/_\/admin\/collections\/tags\/[\w-]+$/);
});
