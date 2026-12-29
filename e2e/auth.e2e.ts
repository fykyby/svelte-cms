import { expect, test, type Page } from '@playwright/test';

const admin = { name: 'Ada', email: 'ada@example.test', password: 'correct horse battery' };
const intruder = { name: 'Eve', email: 'eve@example.test', password: 'another long password' };

const alert = (page: Page) => page.getByRole('alert');

async function fillSignUp(page: Page, { name, email, password }: typeof admin) {
	await page.getByLabel('Name').fill(name);
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Create account' }).click();
}

async function logIn(page: Page, email: string, password: string) {
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Log in' }).click();
}

// The tests build on each other: they start without users, and the first one creates the admin.
test.describe.serial('admin login', () => {
	test('lets only the first visitor create an account', async ({ page, browser }) => {
		const other = await (await browser.newContext()).newPage();
		await other.goto('/_/admin/sign-up', { waitUntil: 'networkidle' });

		await page.goto('/_/admin/login');
		await expect(page).toHaveURL('/_/admin/sign-up');
		await page.goto('/_/admin', { waitUntil: 'networkidle' });
		await expect(page).toHaveURL('/_/admin/sign-up');

		await fillSignUp(page, { ...admin, password: 'too short' });
		await expect(page.getByText('Use at least 12 characters')).toBeVisible();

		await page.getByLabel('Password').fill(admin.password);
		await page.getByRole('button', { name: 'Create account' }).click();
		await expect(page.getByText(admin.email)).toBeVisible();
		await expect(page).toHaveURL('/_/admin');

		// This page was opened while there were no users yet.
		await fillSignUp(other, intruder);
		await expect(other).toHaveURL('/_/admin/login');
		await logIn(other, intruder.email, intruder.password);
		await expect(alert(other)).toHaveText('Wrong email or password');
	});

	test('sends visitors to log in once there is a user', async ({ page }) => {
		for (const path of ['/_/admin', '/_/admin/sign-up']) {
			await page.goto(path);
			await expect(page).toHaveURL('/_/admin/login');
		}
	});

	test('logs in and out', async ({ page, context }) => {
		await page.goto('/_/admin/login', { waitUntil: 'networkidle' });
		await logIn(page, admin.email, 'not the password');
		await expect(alert(page)).toHaveText('Wrong email or password');

		await page.getByLabel('Password').fill(admin.password);
		await page.getByRole('button', { name: 'Log in' }).click();
		await expect(page.getByText(admin.email)).toBeVisible();

		const session = (await context.cookies()).find(({ name }) => name.includes('session_token'));
		expect(session).toMatchObject({ httpOnly: true, sameSite: 'Lax' });

		await page.reload();
		await expect(page.getByText(admin.email)).toBeVisible();
		await page.goto('/_/admin/login');
		await expect(page).toHaveURL('/_/admin');

		await page.waitForLoadState('networkidle');
		await page.getByRole('button', { name: admin.email }).click();
		await page.getByRole('menuitem', { name: 'Toggle theme' }).click();
		await expect(page.locator('html')).toHaveClass(/dark/);

		await page.getByRole('button', { name: admin.email }).click();
		await page.getByRole('menuitem', { name: 'Log out' }).click();
		await expect(page).toHaveURL('/_/admin/login');

		// The old cookie must not work any more either.
		if (session) await context.addCookies([session]);
		await page.goto('/_/admin');
		await expect(page).toHaveURL('/_/admin/login');
	});

	test('works without JavaScript', async ({ browser }) => {
		const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
		await page.goto('/_/admin/login');

		await logIn(page, admin.email, 'not the password');
		await expect(alert(page)).toHaveText('Wrong email or password');
		await expect(page.getByLabel('Password')).toHaveValue('');

		await logIn(page, admin.email, admin.password);
		await expect(page.getByText(admin.email)).toBeVisible();

		await page.context().storageState({ path: 'test-results/admin-session.json' });
	});

	test("doesn't expose Better Auth's own endpoints", async ({ request, baseURL }) => {
		const response = await request.post('/api/auth/sign-up/email', {
			headers: { origin: baseURL ?? '' },
			data: intruder
		});
		expect(response.ok()).toBe(false);
	});

	// Last, as it blocks further attempts for a minute.
	test('limits the number of attempts', async ({ page }) => {
		await page.goto('/_/admin/login', { waitUntil: 'networkidle' });

		await expect(async () => {
			await logIn(page, admin.email, 'not the password');
			await expect(alert(page)).toContainText('Too many attempts', { timeout: 500 });
		}).toPass({ timeout: 20_000 });

		await logIn(page, admin.email, admin.password);
		await expect(alert(page)).toContainText('Too many attempts');
	});
});

test('returns a 404 for unknown admin pages', async ({ request }) => {
	for (const path of ['/_/admin/nope', '/_/admin/constructor']) {
		expect((await request.get(path)).status()).toBe(404);
	}
});
