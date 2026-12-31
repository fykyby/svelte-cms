import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { testDatabaseUrl } from './database.js';
import { adminSession, alert, logIn } from './login.js';
import { openMailbox, type Mailbox } from './mailbox.js';

const sql = postgres(testDatabaseUrl, { max: 1 });
const visitor = { name: 'Joan', email: 'joan@visitor.test', password: 'a long enough password' };
const newEmail = 'clarke@visitor.test';
let mailbox: Mailbox;

test.beforeAll(async () => {
	await sql`delete from cms.user where email in (${visitor.email}, ${newEmail})`;
	mailbox = await openMailbox();
});
test.afterAll(async () => {
	await mailbox.close();
	await sql.end();
});

/** Waits for the next email, and returns the link in it. */
async function nextLink(path: string, count: number): Promise<string> {
	await expect.poll(() => mailbox.emails.length).toBe(count);
	return (
		new RegExp(`http://localhost:4173${path}[^\\s"<]*`).exec(mailbox.emails.at(-1) ?? '')?.[0] ?? ''
	);
}
const open = (page: Page, path: string) => page.goto(path, { waitUntil: 'networkidle' });

// One test, as there is a limit on login attempts, shared with the tests for logging in.
test('visitors create an account, change it, and never get into the admin panel', async ({
	page,
	browser
}) => {
	test.setTimeout(90_000);

	// The account page sends them to log in, and leads to creating an account.
	await open(page, '/account');
	await expect(page).toHaveURL('/login?next=%2Faccount');
	await page.getByRole('link', { name: 'Create an account' }).click();
	// The login page has a field with the same name.
	await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
	await page.getByLabel('Email').fill(visitor.email);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page.getByRole('status')).toContainText(`We sent an email to ${visitor.email}`);
	const signUpLink = await nextLink('/create-account', 1);

	await open(page, signUpLink);
	await expect(page.getByLabel('Email')).toHaveValue(visitor.email);
	await page.getByLabel('Name').fill(visitor.name);
	await page.getByLabel('Password').fill('short');
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByText('Use 9 to 128 characters')).toBeVisible();
	await page.getByLabel('Password').fill(visitor.password);
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page).toHaveURL('/account');
	await expect(page.getByLabel('Name')).toHaveValue(visitor.name);

	// The link only works once, and signing up again says nothing on the page.
	const other = await browser.newContext();
	const otherPage = await other.newPage();
	await open(otherPage, signUpLink);
	await expect(otherPage.getByText('This link has expired')).toBeVisible();
	await otherPage.getByRole('link', { name: 'Get a new link' }).click();
	await otherPage.getByLabel('Email').fill(visitor.email);
	await otherPage.getByRole('button', { name: 'Continue' }).click();
	await expect(otherPage.getByRole('status')).toContainText('We sent an email');
	await nextLink('/login', 2);
	expect(mailbox.emails[1]).toContain('there already is one');

	// Being logged in is not enough for the admin panel, nor are its functions open.
	expect((await page.goto('/_/admin'))?.status()).toBe(403);
	expect((await page.goto('/_/preview/about'))?.status()).toBe(403);
	for (const path of ['/api/auth/get-session', '/api/auth/sign-up/email']) {
		expect((await page.request.get(path)).status()).toBe(404);
	}

	// What they see isn't kept by caches in between.
	const response = await page.goto('/account');
	expect(response?.headers()['cache-control']).toMatch(/private|no-store/);
	await page.waitForLoadState('networkidle');

	await page.getByLabel('Name').fill('Joan Clarke');
	await page.getByRole('button', { name: 'Save name' }).click();
	await expect(page.getByText('Your name was saved.')).toBeVisible();

	await page.getByLabel('New email').fill(visitor.email);
	await page.getByRole('button', { name: 'Change email' }).click();
	await expect(page.getByText('This is already your email')).toBeVisible();
	await page.getByLabel('New email').fill(newEmail);
	await page.getByRole('button', { name: 'Change email' }).click();
	await expect(page.getByText('Open the link that we sent')).toBeVisible();
	await open(page, await nextLink('/confirm-email', 3));
	await page.getByLabel('Current password').fill(visitor.password);
	await page.getByRole('button', { name: 'Confirm email' }).click();
	await expect(page.getByText('Your email was changed.')).toBeVisible();
	await page.getByRole('link', { name: 'Continue' }).click();
	await expect(page.getByText(`Now it is ${newEmail}.`)).toBeVisible();

	await page.getByRole('button', { name: 'Log out' }).click();
	await expect(page).toHaveURL('/');
	await open(page, '/account');
	await expect(page).toHaveURL('/login?next=%2Faccount');

	await page.getByRole('link', { name: 'Forgot your password?' }).click();
	await expect(page.getByRole('button', { name: 'Send link' })).toBeVisible();
	await page.getByLabel('Email').fill(newEmail);
	await page.getByRole('button', { name: 'Send link' }).click();
	await expect(page.getByRole('status')).toContainText('we sent a link');
	await open(page, await nextLink('/new-password', 4));
	const changed = 'a changed long password';
	await page.getByLabel('New password').fill(changed);
	await page.getByRole('button', { name: 'Change password' }).click();
	await expect(page.getByText('Your password was changed.')).toBeVisible();

	// A link can't use the login to lead to another site.
	await open(page, '/login?next=//example.com');
	await logIn(page, newEmail, visitor.password);
	await expect(alert(page)).toContainText('Wrong email or password');
	await logIn(page, newEmail, changed);
	await expect(page).toHaveURL('/account');
	await other.close();

	const context = await browser.newContext({ storageState: adminSession });
	const admin = await context.newPage();
	await open(admin, '/_/admin/users');
	await expect(admin.getByRole('cell', { name: newEmail })).toBeHidden();
	await admin.getByRole('link', { name: 'Visitors' }).click();
	await expect(admin.getByRole('row').filter({ hasText: newEmail })).toContainText('Joan Clarke');
	await admin.getByRole('button', { name: `Delete ${newEmail}` }).click();
	await admin.getByRole('button', { name: 'Delete account' }).click();
	await expect(admin.getByText('No visitors yet')).toBeVisible();
	await context.close();

	await open(page, '/account');
	await expect(page).toHaveURL('/login?next=%2Faccount');
});
