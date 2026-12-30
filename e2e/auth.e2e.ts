import { expect, test } from '@playwright/test';
import { admin, alert, intruder, logIn } from './login.js';

// One by one, as they share the limit on login attempts.
test.describe.serial('admin login', () => {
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
		await expect(page.getByRole('button', { name: admin.name, exact: true })).toBeVisible();

		const session = (await context.cookies()).find(({ name }) => name.includes('session_token'));
		expect(session).toMatchObject({ httpOnly: true, sameSite: 'Lax' });

		await page.reload();
		await expect(page.getByRole('button', { name: admin.name, exact: true })).toBeVisible();
		await page.goto('/_/admin/login');
		await expect(page).toHaveURL('/_/admin');

		await page.waitForLoadState('networkidle');
		await page.getByRole('button', { name: admin.name, exact: true }).click();
		await page.getByRole('menuitem', { name: 'Toggle theme' }).click();
		await expect(page.locator('html')).toHaveClass(/dark/);

		await page.getByRole('button', { name: admin.name, exact: true }).click();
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
		await expect(page.getByRole('button', { name: admin.name, exact: true })).toBeVisible();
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
