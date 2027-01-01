import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { testDatabaseUrl } from './database.js';
import { admin, adminSession, alert, logIn } from './login.js';
import { openMailbox, type Mailbox } from './mailbox.js';

const sql = postgres(testDatabaseUrl, { max: 1 });
const visitor = { name: 'Joan', email: 'joan@visitor.test', password: 'a long enough password' };
const newEmail = 'clarke@visitor.test';
const adminEmail = 'from-an-admin@visitor.test';
let mailbox: Mailbox;

test.beforeAll(async () => {
	await sql`delete from cms.user where email in (${visitor.email}, ${newEmail}, ${adminEmail})`;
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

/**
 * Logs in until it has the expected result. The limit on attempts may be used up, and then it takes a
 * minute until there are new ones. Those that are refused don't count.
 */
const logInUntil = (
	page: Page,
	email: string,
	password: string,
	expected: (options: { timeout: number }) => Promise<void>
) =>
	expect(async () => {
		await logIn(page, email, password);
		await expected({ timeout: 4000 });
	}).toPass({ timeout: 80_000, intervals: [5000] });

/** Loading a page anew forgets the mark. */
const mark = (page: Page) => page.evaluate(() => void Object.assign(window, { isMarked: true }));
const isMarked = (page: Page) => page.evaluate(() => 'isMarked' in window);

// One test, as there is a limit on login attempts, shared with the tests for logging in.
test('visitors create an account, change it, and never get into the admin panel', async ({
	page,
	browser
}) => {
	// It may have to wait for the limits several times, see below.
	test.setTimeout(400_000);

	// The account page sends them to log in, and leads to creating an account.
	await open(page, '/account');
	await expect(page).toHaveURL('/login?next=%2Faccount');
	await page.getByRole('main').getByRole('link', { name: 'Create an account' }).click();
	// The login page has a field with the same name.
	await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
	await page.getByLabel('Email').fill(visitor.email);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page.getByRole('status')).toContainText(`We sent an email to ${visitor.email}`);
	const signUpLink = await nextLink('/sign-up', 1);

	await open(page, signUpLink);
	await expect(page.getByLabel('Email')).toHaveValue(visitor.email);
	await page.getByLabel('Name').fill(visitor.name);
	await page.getByLabel('Password').fill('short');
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByText('Use 9 to 128 characters')).toBeVisible();
	await mark(page);
	await page.getByLabel('Password').fill(visitor.password);
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page).toHaveURL('/account');
	await expect(page.getByLabel('Name')).toHaveValue(visitor.name);
	const header = page.getByRole('banner');
	await expect(header.getByRole('link', { name: visitor.name })).toBeVisible();
	expect(await isMarked(page)).toBe(true);

	// The link only works once, and signing up again says nothing on the page.
	const other = await browser.newContext();
	const otherPage = await other.newPage();
	await open(otherPage, signUpLink);
	await expect(otherPage.getByText('This link has expired')).toBeVisible();
	await otherPage.getByLabel('Email').fill(visitor.email);
	await otherPage.getByRole('button', { name: 'Continue' }).click();
	await expect(otherPage.getByRole('status')).toContainText('We sent an email');
	await nextLink('/login', 2);
	expect(mailbox.emails[1]).toContain('there already is one');

	// Without a link, the pages start with their first step.
	for (const [path, name] of [
		['/sign-up', 'Continue'],
		['/reset-password', 'Send link']
	]) {
		await open(otherPage, path ?? '');
		await expect(otherPage.getByRole('button', { name })).toBeVisible();
		await expect(otherPage.getByRole('alert')).toBeHidden();
	}
	// One that doesn't work leads to a new one.
	await open(otherPage, '/reset-password?token=wrong');
	await otherPage.getByLabel('New password').fill(visitor.password);
	await otherPage.getByRole('button', { name: 'Change password' }).click();
	await expect(otherPage.getByRole('alert')).toContainText('This link has expired');
	await otherPage.getByRole('link', { name: 'Get a new one' }).click();
	await expect(otherPage.getByRole('button', { name: 'Send link' })).toBeVisible();

	// The login page says so to those who are logged in.
	await open(page, '/login');
	await page.getByRole('link', { name: 'Go to your account' }).click();
	await expect(page.getByLabel('Name')).toHaveValue(visitor.name);

	// For the admin panel, they aren't logged in and have no account. Its functions aren't open either.
	for (const path of ['/_/preview/about', '/_/admin']) {
		await open(page, path);
		await expect(page).toHaveURL('/_/admin/login');
	}
	const countSessions = async () =>
		(
			await sql`select 1 from cms.session join cms.user on cms.user.id = user_id
				where email = ${visitor.email}`
		).length;
	const sessions = await countSessions();
	await logInUntil(page, visitor.email, visitor.password, (options) =>
		expect(alert(page)).toHaveText('Wrong email or password', options)
	);
	await expect(page).toHaveURL('/_/admin/login');
	expect(await countSessions()).toBe(sessions);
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
	await expect(header.getByRole('link', { name: 'Joan Clarke' })).toBeVisible();

	await page.getByLabel('New email').fill(visitor.email);
	await page.getByRole('button', { name: 'Change email' }).click();
	await expect(page.getByText('This is already your email')).toBeVisible();
	await page.getByLabel('New email').fill(newEmail);
	await page.getByRole('button', { name: 'Change email' }).click();
	await expect(page.getByText('Open the link that we sent')).toBeVisible();
	await open(page, await nextLink('/login', 3));
	await page.getByLabel('Current password').fill(visitor.password);
	await page.getByRole('button', { name: 'Confirm email' }).click();
	await expect(page.getByText('Your email was changed.')).toBeVisible();
	await page.getByRole('link', { name: 'Continue' }).click();
	await expect(page.getByText(`Now it is ${newEmail}.`)).toBeVisible();

	await header.getByRole('button', { name: 'Log out' }).click();
	await expect(page).toHaveURL('/');
	await expect(header.getByRole('link', { name: 'Log in' })).toBeVisible();
	await open(page, '/account');
	await expect(page).toHaveURL('/login?next=%2Faccount');

	await page.getByRole('link', { name: 'Forgot your password?' }).click();
	await expect(page.getByRole('button', { name: 'Send link' })).toBeVisible();
	await page.getByLabel('Email').fill(newEmail);
	// There can only be three in a minute, and the tests before this one ask for some too.
	await expect(async () => {
		await page.getByRole('button', { name: 'Send link' }).click();
		await expect(page.getByRole('status')).toContainText('we sent a link', { timeout: 2000 });
	}).toPass({ timeout: 70_000, intervals: [3000] });
	await open(page, await nextLink('/reset-password', 4));
	const changed = 'a changed long password';
	await page.getByLabel('New password').fill(changed);
	await page.getByRole('button', { name: 'Change password' }).click();
	await expect(page.getByText('Your password was changed.')).toBeVisible();

	// A link can't use the login to lead to another site.
	await open(page, '/login?next=//example.com');
	await logInUntil(page, newEmail, visitor.password, (options) =>
		expect(alert(page)).toContainText('Wrong email or password', options)
	);
	await logInUntil(page, newEmail, changed, (options) =>
		expect(page).toHaveURL('/account', options)
	);

	// A page for members leads there and back, also from a link inside the site, without a reload.
	await page.getByRole('main').getByRole('button', { name: 'Log out' }).click();
	await expect(page).toHaveURL('/');
	await page.waitForLoadState('networkidle');
	await mark(page);
	await header.getByRole('link', { name: 'Members' }).click();
	await expect(page).toHaveURL('/login?next=%2Fmembers');
	await expect(page.getByLabel('Password')).toBeVisible();
	await page.goBack();
	await expect(page).toHaveURL('/');
	await expect(page.getByRole('heading', { name: 'Pages built from blocks' })).toBeVisible();
	await header.getByRole('link', { name: 'Members' }).click();
	await expect(page).toHaveURL('/login?next=%2Fmembers');
	await logInUntil(page, newEmail, changed, (options) =>
		expect(page).toHaveURL('/members', options)
	);
	await expect(page.getByRole('heading', { name: 'Only for members' })).toBeVisible();
	await expect(header.getByRole('link', { name: 'Joan Clarke' })).toBeVisible();
	expect(await isMarked(page)).toBe(true);
	const members = await page.goto('/members');
	expect(members?.headers()['cache-control']).toBe('private, no-store');

	// Nothing of it stays in the browser after logging out.
	await open(page, '/account');
	await header.getByRole('link', { name: 'Members' }).click();
	await expect(page.getByRole('heading', { name: 'Only for members' })).toBeVisible();
	await page.getByRole('contentinfo').getByRole('link', { name: 'Your account' }).click();
	await page.getByRole('main').getByRole('button', { name: 'Log out' }).click();
	await expect(page).toHaveURL('/');
	await header.getByRole('link', { name: 'Members' }).click();
	await expect(page).toHaveURL('/login?next=%2Fmembers');

	// Nobody else gets anything of it.
	const refused = await other.request.get('/members?page=2&sort=-date', { maxRedirects: 0 });
	expect(refused.status()).toBe(302);
	expect(refused.headers()['cache-control']).toBe('private, no-store');
	expect(refused.headers().location).toContain('/login?next=%2Fmembers');
	expect(await refused.text()).not.toContain('Only for members');
	expect(await (await other.request.get('/sitemap.xml')).text()).not.toContain('/members');
	await other.close();

	const context = await browser.newContext({ storageState: adminSession });
	const adminPage = await context.newPage();
	await open(adminPage, '/_/admin/pages?search=%2Fmembers');
	// There is another one for small screens.
	await expect(
		adminPage.getByTitle('Only for logged-in visitors').filter({ visible: true })
	).toHaveCount(1);
	await adminPage.getByRole('button', { name: 'Actions for /members' }).click();
	await adminPage.getByRole('menuitem', { name: 'Settings' }).click();
	await expect(
		adminPage.getByRole('switch', { name: 'Only for logged-in visitors' })
	).toBeChecked();
	// Editors can see the page, too.
	await open(adminPage, '/members');
	await expect(adminPage.getByRole('heading', { name: 'Only for members' })).toBeVisible();
	await open(adminPage, '/_/admin/users');
	await expect(adminPage.getByRole('cell', { name: newEmail })).toBeHidden();
	const userSearch = await adminPage.getByLabel('Search users').boundingBox();
	await adminPage.getByRole('radio', { name: 'Visitors' }).click();
	await expect(adminPage).toHaveURL('/_/admin/users/visitors');
	// In the same place, although there is no button next to it.
	await expect(adminPage.getByLabel('Search visitors')).toBeVisible();
	expect(await adminPage.getByLabel('Search visitors').boundingBox()).toEqual(userSearch);
	await expect(adminPage.getByRole('row').filter({ hasText: newEmail })).toContainText(
		'Joan Clarke'
	);

	// Suspending logs them out, and the login says why they can't get in.
	const actions = adminPage.getByRole('button', { name: `Actions for ${newEmail}` });
	const visitorRow = adminPage.getByRole('row').filter({ hasText: newEmail });
	await open(page, '/login');
	await logInUntil(page, newEmail, changed, (options) =>
		expect(page).toHaveURL('/account', options)
	);
	await actions.click();
	await adminPage.getByRole('menuitem', { name: 'Suspend' }).click();
	await adminPage.getByRole('button', { name: 'Suspend account' }).click();
	await expect(visitorRow).toContainText('Suspended');
	await open(page, '/account');
	await expect(page).toHaveURL('/login?next=%2Faccount');
	await logInUntil(page, newEmail, changed, (options) =>
		expect(alert(page)).toHaveText('This account is suspended', options)
	);
	await actions.click();
	await adminPage.getByRole('menuitem', { name: 'Unsuspend' }).click();
	await adminPage.getByRole('button', { name: 'Unsuspend account' }).click();
	await expect(visitorRow).not.toContainText('Suspended');

	// Admins can edit the account. The unit tests log in after this, as there is a limit on attempts.
	const dialog = adminPage.getByRole('dialog');
	await actions.click();
	await expect(adminPage.getByRole('menuitem', { name: 'Turn off 2FA' })).toBeHidden();
	await adminPage.getByRole('menuitem', { name: 'Edit' }).click();
	await expect(dialog.getByLabel('Name')).toHaveValue('Joan Clarke');
	await dialog.getByLabel('Email').fill(admin.email);
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog.getByText('Another account has this email')).toBeVisible();
	await dialog.getByLabel('Name').fill('J. Clarke');
	await dialog.getByLabel('Email').fill(adminEmail);
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog).toBeHidden();
	const editedRow = adminPage.getByRole('row').filter({ hasText: adminEmail });
	await expect(editedRow).toContainText('J. Clarke');

	const choose = async (item: string) => {
		await adminPage.getByRole('button', { name: `Actions for ${adminEmail}` }).click();
		await adminPage.getByRole('menuitem', { name: item }).click();
	};
	await choose('Change password');
	await dialog.getByLabel('New password').fill('a password from an admin');
	await dialog.getByRole('button', { name: 'Change password' }).click();
	await expect(dialog).toBeHidden();

	// The showcase has no form to turn it on.
	const twoFactor = editedRow.getByRole('cell', { name: /^(On|Off)$/ });
	await expect(twoFactor).toHaveText('Off');
	await sql`update cms.user set two_factor_enabled = true where email = ${adminEmail}`;
	await open(adminPage, '/_/admin/users/visitors');
	await expect(twoFactor).toHaveText('On');
	await choose('Turn off 2FA');
	await adminPage.getByRole('alertdialog').getByRole('button', { name: 'Turn off' }).click();
	await expect(twoFactor).toHaveText('Off');

	await choose('Delete');
	await adminPage.getByRole('button', { name: 'Delete account' }).click();
	await expect(adminPage.getByText('No visitors yet')).toBeVisible();
	await context.close();

	await open(page, '/account');
	await expect(page).toHaveURL('/login?next=%2Faccount');
});

test('a login that ends while the site is open is noticed without a reload', async ({
	browser
}) => {
	for (const [name, path] of [
		['Members only', '/members'],
		['Your account', '/account']
	] as const) {
		const context = await browser.newContext({ storageState: adminSession });
		const page = await context.newPage();
		const header = page.getByRole('banner');
		await open(page, '/about');
		await expect(page.getByRole('heading', { name: 'About the showcase' })).toBeVisible();
		await expect(header.getByRole('link', { name: admin.name })).toBeVisible();
		await mark(page);

		await context.clearCookies();
		await page.getByRole('contentinfo').getByRole('link', { name }).click();
		await expect(page).toHaveURL(`/login?next=${encodeURIComponent(path)}`);
		await expect(header.getByRole('link', { name: 'Log in' })).toBeVisible();
		await expect(page.getByLabel('Password')).toBeVisible();
		await expect(page.getByText('You are logged in')).toBeHidden();
		await page.goBack();
		await expect(page).toHaveURL('/about');
		await expect(page.getByRole('heading', { name: 'About the showcase' })).toBeVisible();
		expect(await isMarked(page)).toBe(true);
		await context.close();
	}
});

test('the page before a redirect stays until the next one is there', async ({ page }) => {
	await sql`delete from cms.redirects where "from" = '/visitors-moved'`;
	await sql`insert into cms.redirects ${sql({ from: '/visitors-moved', to: '/posts' })}`;
	// Slow enough to see what is on the screen in between.
	await page.route('**/remote/**', async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 100));
		await route.continue();
	});

	for (const [path, end] of [
		['/members', '/login?next=%2Fmembers'],
		['/visitors-moved', '/posts']
	] as const) {
		await open(page, '/about');
		await page.evaluate((path) => {
			const observer = new MutationObserver(() => {
				if (!document.querySelector('header') || !document.querySelector('main h1, main h2'))
					Object.assign(window, { wasBlank: true });
			});
			observer.observe(document.body, { childList: true, subtree: true });
			// A link in the page, so that it is followed like any other.
			document.querySelector('header nav a')?.setAttribute('href', path);
		}, path);
		await page.getByRole('banner').getByRole('link', { name: 'Home', exact: true }).click();
		await expect(page).toHaveURL(end);
		await expect(page.getByRole('heading', { name: 'About the showcase' })).toBeHidden();
		await expect(page.getByRole('main').getByRole('heading').first()).toBeVisible();
		expect(await page.evaluate(() => 'wasBlank' in window)).toBe(false);
	}
	await sql`delete from cms.redirects where "from" = '/visitors-moved'`;
});
