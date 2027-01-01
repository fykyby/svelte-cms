import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { testDatabaseUrl } from './database.js';
import { admin, adminSession, alert, logIn } from './login.js';
import { openMailbox } from './mailbox.js';

test.use({ storageState: adminSession });

const editor = { name: 'Linus', email: 'linus@example.test', password: 'a password for editors' };
const renamed = {
	name: 'Linus T.',
	email: 'linus-new@example.test',
	password: 'a password from an admin'
};
const other = 'canceled@example.test';

const sql = postgres(testDatabaseUrl, { max: 1 });

test.beforeAll(async () => {
	await sql`delete from cms.user where email in (${editor.email}, ${renamed.email}, ${other})`;
	await sql`delete from cms.invitations where email in (${editor.email}, ${renamed.email}, ${other})`;
});

test.afterAll(() => sql.end());

const row = (page: Page, email: string) => page.getByRole('row').filter({ hasText: email });

async function choose(page: Page, email: string, item: string) {
	await page.getByRole('button', { name: `Actions for ${email}`, exact: true }).click();
	await page.getByRole('menuitem', { name: item, exact: true }).click();
}

async function invite(page: Page, email: string) {
	await page.getByRole('button', { name: 'Invite user' }).click();
	await page.getByRole('dialog').getByLabel('Email').fill(email);
	await page.getByRole('dialog').getByRole('button', { name: 'Invite', exact: true }).click();
}

async function openUsers(page: Page) {
	await page.goto('/_/admin/users', { waitUntil: 'networkidle' });
}

// One test, as there is a limit on login attempts, and creating the account counts as one.
test('invites an editor, edits and removes the account', async ({ page, browser }) => {
	// It may have to wait for the limit on login attempts.
	test.setTimeout(150_000);
	const dialog = page.getByRole('dialog');
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: 'Users' }).click();
	await expect(row(page, admin.email)).toContainText('Admin');
	// Nobody can lock themselves out.
	await expect(row(page, admin.email).getByRole('button')).toBeHidden();

	await invite(page, admin.email);
	await expect(dialog.getByText('There is already a user with this email')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();

	// Nothing receives emails yet, so the admin gets the link.
	await invite(page, editor.email.toUpperCase());
	const oldLink = await dialog.getByLabel('Invitation link').inputValue();
	await dialog.getByRole('button', { name: 'Done' }).click();
	await expect(row(page, editor.email)).toContainText('Invited');
	await expect(row(page, editor.email)).toContainText('Editor');

	await invite(page, editor.email);
	await expect(dialog.getByText('This person has already been invited')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();

	const mailbox = await openMailbox();
	await choose(page, editor.email, 'Send new link');
	await dialog.getByRole('button', { name: 'Send new link' }).click();
	await expect(dialog.getByText('Invitation sent')).toBeVisible();
	await expect(dialog.getByLabel('Invitation link')).toBeHidden();
	await dialog.getByRole('button', { name: 'Done' }).click();
	await mailbox.close();
	expect(mailbox.emails).toHaveLength(1);
	expect(mailbox.emails[0]).toContain(`To: ${editor.email}`);
	const link =
		/http:\/\/localhost:4173\/_\/admin\/invitation\?token=[\w-]+/.exec(mailbox.emails[0])?.[0] ??
		'';

	const context = await browser.newContext({ storageState: undefined });
	const invited = await context.newPage();
	const broken = invited.getByText("This link doesn't work");
	await invited.goto(oldLink);
	await expect(broken).toBeVisible();

	await sql`update cms.invitations set expires_at = now() where email = ${editor.email}`;
	await invited.goto(link);
	await expect(broken).toBeVisible();
	await openUsers(page);
	await expect(row(page, editor.email)).toContainText('Invitation expired');
	await sql`
		update cms.invitations set expires_at = now() + interval '1 day' where email = ${editor.email}
	`;

	await invited.goto(link, { waitUntil: 'networkidle' });
	await expect(invited.getByLabel('Email')).toHaveValue(editor.email);
	await invited.getByLabel('Name').fill(editor.name);
	await invited.getByLabel('Password').fill('short');
	await invited.getByRole('button', { name: 'Create account' }).click();
	await expect(invited.getByText('Use at least 9 characters')).toBeVisible();
	await invited.getByLabel('Password').fill(editor.password);
	await invited.getByRole('button', { name: 'Create account' }).click();
	await expect(invited).toHaveURL('/_/admin');
	await expect(invited.getByRole('button', { name: editor.name, exact: true })).toBeVisible();

	// Works once.
	const late = await context.newPage();
	await late.goto(link);
	await expect(late.getByText("This link doesn't work")).toBeVisible();

	// Editors have all of the content, but not the users and the settings, by any way.
	await expect(invited.getByRole('button', { name: 'New page' })).toBeVisible();
	// The dashboard can have a link with this name too.
	const sidebar = invited.getByRole('complementary', { name: 'Sidebar' });
	await expect(sidebar.getByRole('link', { name: 'Redirects' })).toBeVisible();
	await expect(invited.getByRole('link', { name: 'Users' })).toBeHidden();
	await expect(invited.getByRole('link', { name: 'Site Settings', exact: true })).toBeHidden();
	await expect(invited.getByRole('link', { name: 'SEO Check' })).toBeVisible();
	await expect(invited.getByRole('link', { name: 'SEO Settings' })).toBeHidden();
	// Only admins can connect Google, and nobody has.
	await expect(invited.getByRole('link', { name: 'Search Performance' })).toBeHidden();
	for (const path of ['/_/admin/users', '/_/admin/settings', '/_/admin/seo/settings']) {
		expect((await invited.goto(path))?.status()).toBe(403);
	}

	await openUsers(page);
	const listing = page.waitForRequest(/\/listUsers/);
	await page.getByLabel('Search users').fill('linus');
	const url = (await listing).url();
	await expect(row(page, admin.email)).toBeHidden();
	await expect(row(page, editor.email)).toContainText(editor.name);
	expect((await page.request.get(url)).status()).toBe(200);
	expect(await (await page.request.get(url)).text()).toContain(editor.email);
	expect(await (await context.request.get(url)).text()).not.toContain(editor.email);

	// Someone who is logged in, but has no role in the admin panel.
	for (const role of [null, 'customer']) {
		await sql`update cms.user set role = ${role} where email = ${editor.email}`;
		for (const path of ['/_/admin', '/_/admin/account', '/_/admin/login']) {
			await invited.goto(path);
			await expect(invited).toHaveURL('/_/admin/login');
		}
		await openUsers(page);
		await expect(row(page, admin.email)).toBeVisible();
		await expect(row(page, editor.email)).toBeHidden();
	}
	await sql`update cms.user set role = 'editor' where email = ${editor.email}`;

	await openUsers(page);
	// The row without a menu is as high as the others. The last one has half a border less.
	const heights = await Promise.all(
		[admin.email, editor.email].map(async (email) => (await row(page, email).boundingBox())?.height)
	);
	expect(Math.abs((heights[0] ?? 0) - (heights[1] ?? 0))).toBeLessThan(1);

	await choose(page, editor.email, 'Edit');
	await expect(dialog.getByLabel('Name')).toHaveValue(editor.name);
	await dialog.getByLabel('Email').fill(admin.email);
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog.getByText('Another account has this email')).toBeVisible();
	await dialog.getByLabel('Name').fill(renamed.name);
	await dialog.getByLabel('Email').fill(renamed.email);
	await expect(dialog.getByRole('radio', { name: 'Editor' })).toBeChecked();
	await dialog.getByRole('radio', { name: 'Admin' }).click();
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog).toBeHidden();
	await expect(row(page, renamed.email)).toContainText(renamed.name);
	await expect(row(page, renamed.email)).toContainText('Admin');
	expect((await invited.goto('/_/admin/users'))?.status()).toBe(200);
	await expect(invited.getByRole('link', { name: 'Site Settings', exact: true })).toBeVisible();

	await choose(page, renamed.email, 'Change password');
	await expect(dialog.getByRole('heading', { name: 'Change Password', exact: true })).toBeVisible();
	await dialog.getByLabel('New password').fill('short');
	await dialog.getByRole('button', { name: 'Change password' }).click();
	await expect(dialog.getByText('Use at least 9 characters')).toBeVisible();
	await dialog.getByLabel('New password').fill(renamed.password);
	await dialog.getByRole('button', { name: 'Change password' }).click();
	await expect(dialog).toBeHidden();
	// The unit tests log in with the new one, as there is a limit on attempts.
	await invited.goto('/_/admin');
	await expect(invited).toHaveURL('/_/admin/login');

	// They hear why they can't log in, unless the password is wrong.
	await choose(page, renamed.email, 'Suspend');
	await page.getByRole('alertdialog').getByRole('button', { name: 'Suspend account' }).click();
	await expect(row(page, renamed.email)).toContainText('Suspended');
	await expect(async () => {
		await logIn(invited, renamed.email, renamed.password);
		await expect(alert(invited)).toHaveText('This account is suspended', { timeout: 2000 });
	}).toPass({ timeout: 80_000, intervals: [5000] });
	await choose(page, renamed.email, 'Unsuspend');
	await page.getByRole('alertdialog').getByRole('button', { name: 'Unsuspend account' }).click();
	await expect(row(page, renamed.email)).not.toContainText('Suspended');

	await choose(page, renamed.email, 'Remove');
	await page.getByRole('alertdialog').getByRole('button', { name: 'Remove user' }).click();
	await expect(row(page, renamed.email)).toBeHidden();
	await context.close();
});

test('cancels an invitation', async ({ page }) => {
	await openUsers(page);
	await invite(page, other);
	const dialog = page.getByRole('dialog');
	const link = await dialog.getByLabel('Invitation link').inputValue();
	await dialog.getByRole('button', { name: 'Done' }).click();

	await choose(page, other, 'Cancel invitation');
	await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel invitation' }).click();
	await expect(row(page, other)).toBeHidden();
	await page.goto(link);
	await expect(page.getByText("This link doesn't work")).toBeVisible();
});
