import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { hashPassword } from 'better-auth/crypto';
import postgres from 'postgres';
import { testDatabaseUrl } from './database.js';
import { adminSession, alert, logIn } from './login.js';
import { readAppCode, wrongCode } from './totp.js';

const user = { name: 'Margaret', email: 'margaret@example.test', password: 'a password for codes' };

test.beforeAll(async () => {
	const sql = postgres(testDatabaseUrl, { max: 1 });
	const id = randomUUID();
	await sql`delete from cms.user where email = ${user.email}`;
	await sql`insert into cms.user (id, name, email, role) values (${id}, ${user.name}, ${user.email}, 'editor')`;
	await sql`
		insert into cms.account (id, account_id, provider_id, user_id, password, updated_at)
		values (${randomUUID()}, ${id}, 'credential', ${id}, ${await hashPassword(user.password)}, now())
	`;
	await sql.end();
});

/** Logs in until it leads somewhere, as the tests before this can have used up the attempts. */
async function enterPassword(page: Page, path: string) {
	await page.goto('/_/admin/login', { waitUntil: 'networkidle' });
	await expect(async () => {
		await logIn(page, user.email, user.password);
		await expect(page).toHaveURL(path, { timeout: 4000 });
	}).toPass({ timeout: 80_000, intervals: [5000] });
}

const codeField = (page: Page) => page.getByRole('textbox', { name: 'Code', exact: true });
/** Like a person, as the field is a row of boxes. It has to be empty first, as after a wrong code. */
async function typeCode(page: Page, code: string) {
	await expect(codeField(page)).toHaveValue('');
	await codeField(page).pressSequentially(code);
	await expect(codeField(page)).toHaveValue(code);
}
const account = (page: Page) => page.getByRole('button', { name: user.name, exact: true });
const setting = (page: Page) =>
	page.getByRole('main').getByRole('listitem').filter({ hasText: 'Two-Factor Authentication' });
const dialog = (page: Page) => page.getByRole('dialog');

/** Turns it on, and returns the key for the app and the backup codes. */
async function turnOn(page: Page) {
	await page.getByRole('button', { name: 'Edit two-factor authentication' }).click();
	await dialog(page).getByLabel('Current password').fill('not the password');
	await dialog(page).getByRole('button', { name: 'Continue' }).click();
	await expect(dialog(page).getByText('Wrong password')).toBeVisible();
	await dialog(page).getByLabel('Current password').fill(user.password);
	await dialog(page).getByRole('button', { name: 'Continue' }).click();

	await expect(dialog(page).getByRole('img', { name: /QR code/ })).toBeVisible();
	const key = await dialog(page).getByLabel('Key').inputValue();
	await typeCode(page, wrongCode(key));
	await dialog(page).getByRole('button', { name: 'Turn on' }).click();
	await expect(dialog(page).getByText('Wrong code')).toBeVisible();
	await typeCode(page, readAppCode(key));
	await dialog(page).getByRole('button', { name: 'Turn on' }).click();

	const list = dialog(page).getByRole('list', { name: 'Backup codes' });
	await expect(list.getByRole('listitem')).toHaveCount(10);
	const backupCodes = await list.getByRole('listitem').allTextContents();
	await dialog(page).getByRole('button', { name: 'Done' }).click();
	await expect(dialog(page)).toBeHidden();
	await expect(setting(page)).toContainText('On:');
	return { key, backupCodes };
}

// One test, as there is a limit on login attempts.
test('logs in with a code, until an admin turns that off', async ({ page, browser }) => {
	test.setTimeout(240_000);
	await enterPassword(page, '/_/admin');
	await page.goto('/_/admin/account', { waitUntil: 'networkidle' });
	await expect(setting(page)).toContainText('Off:');
	await turnOn(page);

	await page.getByRole('button', { name: 'Edit two-factor authentication' }).click();
	await dialog(page).getByLabel('Current password').fill(user.password);
	await dialog(page).getByRole('button', { name: 'Turn off' }).click();
	await expect(dialog(page)).toBeHidden();
	await expect(setting(page)).toContainText('Off:');

	const { key, backupCodes } = await turnOn(page);
	await page.getByRole('button', { name: 'Edit backup codes' }).click();
	await dialog(page).getByLabel('Current password').fill(user.password);
	await dialog(page).getByRole('button', { name: 'Make new codes' }).click();
	const list = dialog(page).getByRole('list', { name: 'Backup codes' });
	await expect(list.getByRole('listitem')).toHaveCount(10);
	const newCodes = await list.getByRole('listitem').allTextContents();
	expect(newCodes).not.toContain(backupCodes[0]);
	await dialog(page).getByRole('button', { name: 'Done' }).click();
	await expect(dialog(page)).toBeHidden();

	await account(page).click();
	await page.getByRole('menuitem', { name: 'Log out' }).click();
	await expect(page).toHaveURL('/_/admin/login');
	await page.goto('/_/admin/login/code');
	await expect(page).toHaveURL('/_/admin/login');

	await enterPassword(page, '/_/admin/login/code');
	// The password alone opens nothing.
	await page.goto('/_/admin/account');
	await expect(page).toHaveURL('/_/admin/login');
	await page.goto('/_/admin/login/code', { waitUntil: 'networkidle' });
	await expect(codeField(page)).toBeFocused();
	await typeCode(page, wrongCode(key));
	await page.getByRole('button', { name: 'Log in' }).click();
	await expect(page.getByText('Wrong code')).toBeVisible();
	await typeCode(page, readAppCode(key));
	await page.getByRole('button', { name: 'Log in' }).click();
	await expect(page).toHaveURL('/_/admin');
	await expect(account(page)).toBeVisible();

	const simple = await browser.newContext({ javaScriptEnabled: false });
	const simplePage = await simple.newPage();
	await enterPassword(simplePage, '/_/admin/login/code');
	await simplePage.getByRole('link', { name: 'Use a backup code' }).click();
	await simplePage.getByLabel('Backup code').fill(newCodes[0] ?? '');
	await simplePage.getByRole('button', { name: 'Log in' }).click();
	await expect(simplePage).toHaveURL('/_/admin');
	await simple.close();

	// The form of the site has no step for the code.
	const visitor = await browser.newContext();
	const site = await visitor.newPage();
	await site.goto('/login', { waitUntil: 'networkidle' });
	await expect(async () => {
		await logIn(site, user.email, user.password);
		await expect(alert(site)).toContainText('needs a code', { timeout: 4000 });
	}).toPass({ timeout: 80_000, intervals: [5000] });
	await visitor.close();

	const admin = await browser.newContext({ storageState: adminSession });
	const users = await admin.newPage();
	await users.goto('/_/admin/users', { waitUntil: 'networkidle' });
	const row = users.getByRole('row').filter({ hasText: user.email });
	const state = row.getByRole('cell', { name: /^(On|Off)$/ });
	await expect(state).toHaveText('On');
	await users.getByRole('button', { name: `Actions for ${user.email}`, exact: true }).click();
	await users.getByRole('menuitem', { name: 'Turn off 2FA' }).click();
	await users.getByRole('alertdialog').getByRole('button', { name: 'Turn off' }).click();
	await expect(state).toHaveText('Off');
	await admin.close();

	await page.reload({ waitUntil: 'networkidle' });
	await account(page).click();
	await page.getByRole('menuitem', { name: 'Log out' }).click();
	await expect(page).toHaveURL('/_/admin/login');
	await enterPassword(page, '/_/admin');
});
