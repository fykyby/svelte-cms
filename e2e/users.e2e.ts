import { randomUUID } from 'node:crypto';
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
const writer = {
	name: 'Dorothy',
	email: 'dorothy@example.test',
	password: 'a password to write'
};

const sql = postgres(testDatabaseUrl, { max: 1 });

test.beforeAll(async () => {
	await sql`delete from cms.user where email in (${editor.email}, ${renamed.email}, ${other}, ${writer.email})`;
	await sql`delete from cms.invitations where email in (${editor.email}, ${renamed.email}, ${other}, ${writer.email})`;
	await sql`delete from cms.roles where id <> 'editor'`;
});

test.afterAll(() => sql.end());

const row = (page: Page, email: string) => page.getByRole('row').filter({ hasText: email });

async function choose(page: Page, email: string, item: string) {
	await page.getByRole('button', { name: `Actions for ${email}`, exact: true }).click();
	await page.getByRole('menuitem', { name: item, exact: true }).click();
}

async function invite(page: Page, email: string, role = 'Editor') {
	await page.getByRole('button', { name: 'Invite user' }).click();
	await page.getByRole('dialog').getByLabel('Email').fill(email);
	await page.getByRole('dialog').getByRole('combobox', { name: 'Role' }).click();
	await page.getByRole('option', { name: role, exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Invite', exact: true }).click();
}

async function openUsers(page: Page) {
	await page.goto('/_/admin/users', { waitUntil: 'networkidle' });
}

test('invites an editor, edits and removes the account', async ({ page, browser }) => {
	test.setTimeout(60_000);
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
	const role = dialog.getByRole('combobox', { name: 'Role' });
	await expect(role).toHaveText('Editor');
	await role.click();
	await page.getByRole('option', { name: 'Admin', exact: true }).click();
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
	// It logged them out everywhere.
	await invited.goto('/_/admin');
	await expect(invited).toHaveURL('/_/admin/login');

	// They hear why they can't log in, unless the password is wrong.
	await choose(page, renamed.email, 'Suspend');
	await page.getByRole('alertdialog').getByRole('button', { name: 'Suspend account' }).click();
	await expect(row(page, renamed.email)).toContainText('Suspended');
	await logIn(invited, renamed.email, renamed.password);
	await expect(alert(invited)).toHaveText('This account is suspended');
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

test('makes a role that can only write drafts of posts', async ({ page, browser }) => {
	test.setTimeout(60_000);
	const dialog = page.getByRole('dialog');
	const tick = (name: string) => page.getByRole('checkbox', { name, exact: true });

	await openUsers(page);
	await page.getByRole('radio', { name: 'Roles' }).click();
	await expect(page).toHaveURL('/_/admin/users/roles');
	await expect(row(page, 'Admin').getByRole('button')).toBeHidden();

	await page.getByRole('button', { name: 'Create role' }).click();
	await dialog.getByLabel('Name').fill('Editor');
	await dialog.getByRole('button', { name: 'Create role' }).click();
	await expect(dialog.getByText('There is already a role with this name')).toBeVisible();
	await dialog.getByLabel('Name').fill('Writer');
	await dialog.getByRole('button', { name: 'Create role' }).click();
	await expect(page).toHaveURL(/\/_\/admin\/users\/roles\/[\w-]+$/);
	const rolePage = page.url();

	// Nothing can be done with private items without seeing them.
	await expect(tick('Messages: Delete')).toBeDisabled();
	await tick('Messages: View').click();
	await expect(tick('Messages: Delete')).toBeEnabled();
	await tick('Messages: View').click();
	// What all collections have, each has too.
	await tick('All Collections: Edit').click();
	await expect(tick('Posts: Edit')).toBeChecked();
	await expect(tick('Posts: Edit')).toBeDisabled();
	await tick('All Collections: Edit').click();
	await expect(tick('Posts: Edit')).not.toBeChecked();
	await tick('Posts: Edit').click();
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('Role saved')).toBeVisible();
	await page.reload({ waitUntil: 'networkidle' });
	await expect(tick('Posts: Edit')).toBeChecked();
	await expect(tick('Posts: Publish')).not.toBeChecked();

	await openUsers(page);
	await invite(page, writer.email, 'Writer');
	const link = await dialog.getByLabel('Invitation link').inputValue();
	await dialog.getByRole('button', { name: 'Done' }).click();
	await expect(row(page, writer.email)).toContainText('Writer');

	const context = await browser.newContext({ storageState: undefined });
	const own = await context.newPage();
	await own.goto(link, { waitUntil: 'networkidle' });
	await own.getByLabel('Name').fill(writer.name);
	await own.getByLabel('Password').fill(writer.password);
	await own.getByRole('button', { name: 'Create account' }).click();
	await expect(own).toHaveURL('/_/admin');

	// Only what the role allows is there, and the server refuses the rest.
	const sidebar = own.getByRole('complementary', { name: 'Sidebar' });
	await expect(sidebar.getByRole('link', { name: 'Collections' })).toBeVisible();
	await expect(sidebar.getByRole('link', { name: 'Redirects' })).toBeHidden();
	await expect(own.getByRole('button', { name: 'New page' })).toBeHidden();
	await expect(own.getByRole('link', { name: 'Messages' })).toBeHidden();
	await expect(sidebar.getByRole('link', { name: 'SEO Check' })).toBeHidden();
	await expect(sidebar.getByRole('link', { name: 'Users' })).toBeHidden();
	await expect(own.getByRole('heading', { name: 'SEO Check' })).toBeHidden();
	for (const path of [
		'redirects',
		'collections/messages',
		'users',
		'users/visitors',
		'users/roles',
		'media/uploads',
		'seo'
	]) {
		expect((await own.goto(`/_/admin/${path}`))?.status()).toBe(403);
	}

	await own.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await expect(own.getByRole('checkbox')).toHaveCount(0);
	await own.getByRole('table').getByRole('link', { name: '/', exact: true }).click();
	await expect(own.getByText("Your role doesn't allow you to edit this")).toBeVisible();
	await expect(own.getByRole('navigation', { name: 'Blocks' })).toBeVisible();
	for (const name of ['Save', 'Publish', 'Settings', 'Delete', 'Add block', 'SEO']) {
		await expect(own.getByRole('button', { name, exact: true })).toBeHidden();
	}

	// The address that the SEO check leads to doesn't open the panel either.
	await own.goto(own.url() + '#seo');
	await own.reload({ waitUntil: 'networkidle' });
	await expect(own.getByRole('navigation', { name: 'Blocks' })).toBeVisible();
	await expect(own.getByRole('group', { name: 'SEO' })).toBeHidden();

	// Private files are left out, also at their address.
	const [hidden, shown] = [randomUUID(), randomUUID()];
	await sql`
		insert into cms.media (id, folder, name, type, size, key_name, file_name, access)
		values (${hidden}, ${randomUUID()}, 'writer-secret.pdf', 'application/pdf', 1, 'writer-secret.pdf',
			'writer-secret.pdf', 'private'),
			(${shown}, ${randomUUID()}, 'writer-shown.pdf', 'application/pdf', 1, 'writer-shown.pdf',
			'writer-shown.pdf', 'public')`;
	const library = async (page: Page) => {
		await page.goto('/_/admin/media', { waitUntil: 'networkidle' });
		await page.getByRole('searchbox').fill('writer-');
		await expect(page.getByRole('button', { name: 'writer-shown.pdf', exact: true })).toBeVisible();
	};
	await library(page);
	await expect(page.getByRole('button', { name: 'writer-secret.pdf', exact: true })).toBeVisible();
	await library(own);
	await expect(own.getByRole('button', { name: 'writer-secret.pdf', exact: true })).toBeHidden();
	await own.getByRole('button', { name: 'Access' }).click();
	await expect(own.getByText('Public', { exact: true })).toBeVisible();
	await expect(own.getByText('Private', { exact: true })).toBeHidden();
	expect((await own.request.get(`/_/media/${hidden}/writer-secret.pdf`)).status()).toBe(404);

	await own.goto('/_/admin/collections/posts', { waitUntil: 'networkidle' });
	await own.getByRole('button', { name: 'New post' }).click();
	await own.getByRole('dialog').getByLabel('Title').fill('Written by a writer');
	await own.getByRole('dialog').getByRole('button', { name: 'Create' }).click();
	await expect(own).toHaveURL(/\/collections\/posts\/[\w-]+/);
	await expect(own.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
	await expect(own.getByRole('button', { name: 'Edit slug' })).toBeVisible();
	await expect(own.getByRole('button', { name: 'Publish', exact: true })).toBeHidden();
	await expect(own.getByRole('button', { name: 'Delete', exact: true })).toBeHidden();

	// A role that someone has can't be deleted.
	await page.goto('/_/admin/users/roles', { waitUntil: 'networkidle' });
	await expect(row(page, 'Writer')).toContainText('1');
	await choose(page, 'Writer', 'Delete');
	const confirm = page.getByRole('alertdialog');
	await confirm.getByRole('button', { name: 'Delete role' }).click();
	await expect(confirm.getByText('Someone has this role')).toBeVisible();
	await confirm.getByRole('button', { name: 'Cancel' }).click();

	// A change works at once.
	await page.goto(rolePage, { waitUntil: 'networkidle' });
	await tick('Posts: Publish').click();
	await tick('Posts: Delete').click();
	for (const area of ['Users', 'SEO Check', 'Private Media']) await tick(`${area}: View`).click();
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('Role saved')).toBeVisible();
	await own.reload({ waitUntil: 'networkidle' });
	await expect(own.getByRole('button', { name: 'Publish', exact: true })).toBeVisible();
	await own.getByRole('button', { name: 'Delete', exact: true }).click();
	await own
		.getByRole('alertdialog')
		.getByRole('button', { name: /Delete/ })
		.click();
	await expect(own).toHaveURL(/\/collections\/posts$/);

	// Users and visitors can be seen, but not changed.
	await sidebar.getByRole('link', { name: 'Users' }).click();
	await expect(row(own, writer.email)).toContainText('Writer');
	await expect(own.getByRole('button', { name: 'Invite user' })).toBeHidden();
	await expect(own.getByRole('button', { name: /^Actions for/ })).toHaveCount(0);
	await expect(own.getByRole('radio', { name: 'Roles' })).toBeHidden();
	await own.getByRole('radio', { name: 'Visitors' }).click();
	await expect(own).toHaveURL('/_/admin/users/visitors');
	expect((await own.goto('/_/admin/users/roles'))?.status()).toBe(403);

	expect((await own.goto('/_/admin/seo'))?.status()).toBe(200);
	await library(own);
	await expect(own.getByRole('button', { name: 'writer-secret.pdf', exact: true })).toBeVisible();

	// A private item can have a private file that the role doesn't let them see.
	const data = { name: 'Joan', email: 'joan@example.test', message: 'Hello', attachment: hidden };
	const [message] = await sql`insert into cms.items ${sql({
		collection: 'messages',
		slug: 'writer-message',
		draft: { version: 1, data }
	})} returning id`;
	const permissions = ['collections/messages.view'];
	await sql`update cms.roles set permissions = ${sql.json(permissions)} where name = 'Writer'`;
	await own.goto(`/_/admin/collections/messages/${message?.id}`, { waitUntil: 'networkidle' });
	await expect(
		own.getByText("This file is private, and your role doesn't let you see it.")
	).toBeVisible();
	await expect(own.getByRole('link', { name: 'Download' })).toBeHidden();
	await sql`delete from cms.items where id = ${String(message?.id)}`;
	await sql`delete from cms.media where id in (${hidden}, ${shown})`;
	await context.close();

	await openUsers(page);
	await choose(page, writer.email, 'Remove');
	await page.getByRole('alertdialog').getByRole('button', { name: 'Remove user' }).click();
	await expect(row(page, writer.email)).toBeHidden();
	await page.goto('/_/admin/users/roles', { waitUntil: 'networkidle' });
	await choose(page, 'Writer', 'Delete');
	await confirm.getByRole('button', { name: 'Delete role' }).click();
	await expect(row(page, 'Writer')).toBeHidden();
});
