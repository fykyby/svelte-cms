import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { hashPassword } from 'better-auth/crypto';
import postgres from 'postgres';
import { testDatabaseUrl } from './database.js';
import { alert, logIn } from './login.js';
import { openMailbox, type Mailbox } from './mailbox.js';

// Someone else than the admin of the other tests, whose session would end with a new password.
const user = { name: 'Grace', email: 'grace@example.test', password: 'a long enough password' };
const newEmail = 'hopper@example.test';

let mailbox: Mailbox;

test.beforeAll(async () => {
	mailbox = await openMailbox();

	const sql = postgres(testDatabaseUrl, { max: 1 });
	const id = randomUUID();
	await sql`delete from cms.user where email in (${user.email}, ${newEmail})`;
	await sql`insert into cms.user (id, name, email, role) values (${id}, ${user.name}, ${user.email}, 'editor')`;
	await sql`
		insert into cms.account (id, account_id, provider_id, user_id, password, updated_at)
		values (${randomUUID()}, ${id}, 'credential', ${id}, ${await hashPassword(user.password)}, now())
	`;
	await sql.end();
});

test.afterAll(() => mailbox.close());

/** Opens the dialog to change something. */
async function change(page: Page, title: string) {
	await page.getByRole('button', { name: `Change ${title}` }).click();
	return page.getByRole('dialog');
}

const findLink = (email: string | undefined, path: string) =>
	new RegExp(`http://localhost:4173/_/admin/${path}\\?token=[\\w.-]+`).exec(email ?? '')?.[0] ?? '';

// One test, as there is a limit on login attempts, shared with the tests for logging in.
test('changes the name, email and password, and resets a forgotten one', async ({
	page,
	browser
}) => {
	const changed = 'a changed long password, zażółć';
	const reset = 'a password after the reset';

	await page.goto('/_/admin/login', { waitUntil: 'networkidle' });
	await logIn(page, user.email, user.password);
	await expect(page.getByRole('button', { name: user.name, exact: true })).toBeVisible();

	const other = await browser.newContext();
	const otherPage = await other.newPage();
	await otherPage.goto('/_/admin/login', { waitUntil: 'networkidle' });
	await logIn(otherPage, user.email, user.password);
	await expect(otherPage.getByRole('button', { name: user.name, exact: true })).toBeVisible();

	await page.getByRole('button', { name: user.name, exact: true }).click();
	await page.getByRole('menuitem', { name: 'Account' }).click();
	await expect(page).toHaveURL('/_/admin/account');

	const item = (title: string) =>
		page.getByRole('main').getByRole('listitem').filter({ hasText: title });

	let dialog = await change(page, 'name');
	await expect(dialog.getByLabel('Name')).toHaveValue(user.name);
	await dialog.getByLabel('Name').fill('');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog.getByText('Enter your name')).toBeVisible();
	await dialog.getByLabel('Name').fill('Grace Hopper');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog).toBeHidden();
	await expect(item('Name')).toContainText('Grace Hopper');

	dialog = await change(page, 'password');
	await dialog.getByLabel('Current password').fill('not the password');
	await dialog.getByLabel('New password').fill(changed);
	await dialog.getByRole('button', { name: 'Change password' }).click();
	await expect(dialog.getByText('Wrong password')).toBeVisible();
	await dialog.getByLabel('Current password').fill(user.password);
	await dialog.getByLabel('New password').fill(changed);
	await dialog.getByRole('button', { name: 'Change password' }).click();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL('/_/admin/account');

	// Only the other session has ended.
	await otherPage.goto('/_/admin');
	await expect(otherPage).toHaveURL('/_/admin/login');

	dialog = await change(page, 'email');
	await dialog.getByLabel('New email').fill(newEmail);
	await dialog.getByRole('button', { name: 'Send link' }).click();
	await expect(dialog.getByText('Check your email')).toBeVisible();
	await dialog.getByRole('button', { name: 'Done' }).click();

	// It only changes once the link is used with the password, on any device.
	await expect.poll(() => mailbox.emails.length).toBe(1);
	expect(mailbox.emails[0]).toContain(`To: ${newEmail}`);
	const openLink = async () => {
		await otherPage.goto(findLink(mailbox.emails[0], 'confirm-email'), {
			waitUntil: 'networkidle'
		});
	};
	const confirm = async (password: string) => {
		await otherPage.getByLabel('Current password').fill(password);
		await otherPage.getByRole('button', { name: 'Confirm email' }).click();
	};
	await openLink();
	await confirm('');
	await expect(otherPage.getByText('Enter your password')).toBeVisible();
	await confirm(user.password);
	await expect(otherPage.getByText('Wrong password')).toBeVisible();
	await page.reload({ waitUntil: 'networkidle' });
	await expect(item('Email')).toContainText(user.email);
	await confirm(changed);
	await expect(otherPage.getByText('Email changed')).toBeVisible();
	await openLink();
	await confirm(changed);
	await expect(alert(otherPage)).toHaveText('This link has expired or was already used');
	await page.reload({ waitUntil: 'networkidle' });
	await expect(item('Email')).toContainText(newEmail);

	// The old address no longer has an account, but the page doesn't tell.
	for (const address of [user.email, newEmail]) {
		await otherPage.goto('/_/admin/login', { waitUntil: 'networkidle' });
		await otherPage.getByRole('link', { name: 'Forgot your password?' }).click();
		// The login page has a field with the same name.
		await expect(otherPage.getByRole('button', { name: 'Send link' })).toBeVisible();
		await otherPage.getByLabel('Email').fill(address);
		await otherPage.getByRole('button', { name: 'Send link' }).click();
		await expect(otherPage.getByRole('status')).toContainText(`If ${address} has an account`);
	}

	await expect.poll(() => mailbox.emails.length).toBe(2);
	expect(mailbox.emails[1]).toContain(`To: ${newEmail}`);
	const link = findLink(mailbox.emails[1], 'reset-password');

	const useLink = async () => {
		await otherPage.goto(link, { waitUntil: 'networkidle' });
		await otherPage.getByLabel('New password').fill(reset);
		await otherPage.getByRole('button', { name: 'Change password' }).click();
	};
	await useLink();
	await expect(otherPage.getByText('You can now log in')).toBeVisible();
	await useLink();
	await expect(alert(otherPage)).toHaveText('This link has expired or was already used');

	// Resetting ends every session.
	await page.goto('/_/admin/account');
	await expect(page).toHaveURL('/_/admin/login');
	await page.waitForLoadState('networkidle');
	await logIn(page, newEmail, reset);
	await expect(page.getByRole('button', { name: 'Grace Hopper', exact: true })).toBeVisible();
	await other.close();
});

test('asks for a reset link without JavaScript', async ({ browser }) => {
	const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
	await page.goto('/_/admin/forgot-password');
	await page.getByLabel('Email').fill('nobody@example.test');
	await page.getByRole('button', { name: 'Send link' }).click();
	await expect(page.getByRole('status')).toContainText('If nobody@example.test has an account');
});
