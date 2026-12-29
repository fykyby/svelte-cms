import { expect, test } from '@playwright/test';

// The showcase only gets the admin panel's styles through the package's styles.css, like an app
// that installs it. Without them everything still works, so the other tests wouldn't notice.
test('styles the admin panel', async ({ page }) => {
	await page.goto('/_/admin');

	const sidebar = await page.locator('[data-slot="sidebar"]').boundingBox();
	const table = await page.getByRole('table').boundingBox();
	if (!sidebar || !table) throw new Error('The sidebar or the table is not visible');

	expect(table.x - (sidebar.x + sidebar.width)).toBeCloseTo(24, 0);
	await expect(page.getByRole('columnheader', { name: 'Status' })).toBeVisible();

	await page.setViewportSize({ width: 390, height: 780 });
	await expect(page.getByRole('columnheader', { name: 'Status' })).toBeHidden();
});

test('keeps the header at the top and in line with the content', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 300 });
	await page.goto('/_/admin', { waitUntil: 'networkidle' });

	const create = await page.getByRole('button', { name: 'New page' }).boundingBox();
	const search = await page.locator('[data-slot="input-group"]').boundingBox();
	const table = await page.getByRole('table').boundingBox();
	if (!create || !search || !table) throw new Error('Something is not visible');
	expect(search.x + search.width).toBeCloseTo(table.x + table.width, 0);
	expect(search.width).toBeLessThan(table.width / 2);
	expect(search.y + search.height / 2).toBeCloseTo(create.y + create.height / 2, 0);
	expect(create.x).toBeCloseTo(table.x, 0);

	await page.mouse.move(700, 200);
	await page.mouse.wheel(0, 200);
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
	expect((await page.locator('header').boundingBox())?.y).toBe(0);
});
