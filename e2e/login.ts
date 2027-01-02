import type { Page } from '@playwright/test';

/** The session of the admin, for tests that start logged in. */
export const adminSession = 'test-results/admin-session.json';

/** What the test server signs with. */
export const secret = 'only-for-tests-and-long-enough-to-be-accepted';

export const admin = { name: 'Ada', email: 'ada@example.test', password: 'correct horse battery' };
export const intruder = {
	name: 'Eve',
	email: 'eve@example.test',
	password: 'another long password'
};

export const alert = (page: Page) => page.getByRole('alert');

export async function logIn(page: Page, email: string, password: string) {
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Log in' }).click();
}
