import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { hashPassword } from 'better-auth/crypto';
import postgres from 'postgres';
import { testDatabaseUrl } from './database.js';
import { alert, logIn } from './login.js';

const user = { name: 'Maria', email: 'maria@example.test', password: 'a long enough password' };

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

const html = (page: Page) => page.locator('html');
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

// One by one, as they share the user.
test.describe.configure({ mode: 'serial' });

test('starts in the language of the browser', async ({ browser }) => {
	const page = await (await browser.newContext({ locale: 'pl-PL' })).newPage();
	await page.goto('/_/admin/login', { waitUntil: 'networkidle' });
	await expect(heading(page, 'Logowanie')).toBeVisible();
	await expect(html(page)).toHaveAttribute('lang', 'pl');

	// What the browser checks, and what only the server knows.
	await page.getByRole('button', { name: 'Zaloguj się' }).click();
	await expect(page.getByText('Wpisz adres e-mail')).toBeVisible();
	await page.getByLabel('E-mail').fill(user.email);
	await page.getByLabel('Hasło').fill('not the password');
	await page.getByRole('button', { name: 'Zaloguj się' }).click();
	await expect(alert(page)).toContainText('Nieprawidłowy e-mail lub hasło');

	await page.getByRole('button', { name: 'English' }).click();
	await expect(heading(page, 'Log In')).toBeVisible();
	await expect(html(page)).toHaveAttribute('lang', 'en');
	await page.reload();
	await expect(heading(page, 'Log In')).toBeVisible();
});

test('changes the language of the login page without JavaScript', async ({ browser }) => {
	const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
	await page.goto('/_/admin/login');
	await page.getByRole('button', { name: 'Polski' }).click();
	await expect(heading(page, 'Logowanie')).toBeVisible();
});

test('keeps the language that a user chose, on other devices too', async ({ page, browser }) => {
	await page.goto('/_/admin/login', { waitUntil: 'networkidle' });
	await logIn(page, user.email, user.password);
	await expect(heading(page, 'Dashboard')).toBeVisible();

	await page.goto('/_/admin/account', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Edit language' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('combobox', { name: 'Language' }).click();
	await page.getByRole('option', { name: 'Polski' }).click();
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(heading(page, 'Konto')).toBeVisible();
	await expect(html(page)).toHaveAttribute('lang', 'pl');

	const other = await (await browser.newContext()).newPage();
	await other.goto('/_/admin/login', { waitUntil: 'networkidle' });
	await expect(heading(other, 'Log In')).toBeVisible();
	await logIn(other, user.email, user.password);
	await expect(heading(other, 'Pulpit')).toBeVisible();
	await expect(html(other)).toHaveAttribute('lang', 'pl');

	// Collections can have labels for each language, but don't have to.
	await other.goto('/_/admin/collections/posts', { waitUntil: 'networkidle' });
	await expect(heading(other, 'Wpisy')).toBeVisible();
	await other.goto('/_/admin/collections/categories', { waitUntil: 'networkidle' });
	await expect(heading(other, 'Categories')).toBeVisible();

	// The kit's own texts are in it too.
	await other.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await other.getByRole('button', { name: 'Nowa strona' }).click();
	await expect(other.getByRole('dialog').getByRole('button', { name: 'Zamknij' })).toBeVisible();
});

test('leaves the site as it is', async ({ browser }) => {
	const context = await browser.newContext({ locale: 'pl-PL' });
	const page = await context.newPage();
	await page.goto('/_/admin/login');
	await expect(html(page)).toHaveAttribute('lang', 'pl');
	await page.goto('/');
	await expect(html(page)).toHaveAttribute('lang', 'en');
	const response = await page.request.get('/');
	expect(response.headers()['set-cookie']).toBeUndefined();
});
