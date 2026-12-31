import { expect, test, type Locator, type Page } from '@playwright/test';
import { admin, alert, intruder, logIn } from './login.js';

/**
 * Logs in until it shows what is expected. The tests before these can have used up the attempts, and
 * then it takes a minute until there are new ones. Those that are refused don't count.
 */
async function logInUntil(page: Page, password: string, expected: Locator) {
	await expect(async () => {
		await logIn(page, admin.email, password);
		await expect(expected).toBeVisible({ timeout: 4000 });
	}).toPass({ timeout: 80_000, intervals: [5000] });
}

const wrongPassword = (page: Page) => alert(page).filter({ hasText: 'Wrong email or password' });
const account = (page: Page) => page.getByRole('button', { name: admin.name, exact: true });

// One by one, as they share the limit on login attempts.
test.describe.serial('admin login', () => {
	test.describe.configure({ timeout: 120_000 });

	test('sends visitors to log in once there is a user', async ({ page }) => {
		for (const path of ['/_/admin', '/_/admin/sign-up']) {
			await page.goto(path);
			await expect(page).toHaveURL('/_/admin/login');
		}
	});

	test('logs in and out', async ({ page, context }) => {
		await page.goto('/_/admin/login', { waitUntil: 'networkidle' });
		await logInUntil(page, 'not the password', wrongPassword(page));
		await logInUntil(page, admin.password, account(page));

		const session = (await context.cookies()).find(({ name }) => name.includes('session_token'));
		expect(session).toMatchObject({ httpOnly: true, sameSite: 'Lax' });

		await page.reload();
		await expect(account(page)).toBeVisible();
		await page.goto('/_/admin/login');
		await expect(page).toHaveURL('/_/admin');

		await page.waitForLoadState('networkidle');
		await account(page).click();
		await page.getByRole('menuitem', { name: 'Toggle theme' }).click();
		await expect(page.locator('html')).toHaveClass(/dark/);

		await account(page).click();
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

		await logInUntil(page, 'not the password', wrongPassword(page));
		await expect(page.getByLabel('Password')).toHaveValue('');
		await logInUntil(page, admin.password, account(page));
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
