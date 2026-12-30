import { expect, test, type Page } from '@playwright/test';
import { admin, adminSession, alert, intruder, logIn } from './login.js';

async function fillSignUp(page: Page, { name, email, password }: typeof admin) {
	await page.getByLabel('Name').fill(name);
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Create account' }).click();
}

// Runs before the other admin tests, as it needs a site without users. They use its session.
test('lets only the first visitor create an account', async ({ page, browser }) => {
	const other = await (await browser.newContext()).newPage();
	await other.goto('/_/admin/sign-up', { waitUntil: 'networkidle' });

	await page.goto('/_/admin/login');
	await expect(page).toHaveURL('/_/admin/sign-up');
	await page.goto('/_/admin', { waitUntil: 'networkidle' });
	await expect(page).toHaveURL('/_/admin/sign-up');

	await fillSignUp(page, { ...admin, password: 'only 8 c' });
	await expect(page.getByText('Use at least 9 characters')).toBeVisible();

	await page.getByLabel('Password').fill(admin.password);
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByRole('button', { name: admin.name, exact: true })).toBeVisible();
	await expect(page).toHaveURL('/_/admin');

	await page.context().storageState({ path: adminSession });

	// This page was opened while there were no users yet.
	await fillSignUp(other, intruder);
	await expect(other).toHaveURL('/_/admin/login');
	await logIn(other, intruder.email, intruder.password);
	await expect(alert(other)).toHaveText('Wrong email or password');
});
