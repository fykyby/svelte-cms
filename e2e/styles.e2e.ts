import { expect, test } from '@playwright/test';

// The showcase only gets the admin panel's styles through the package's styles.css, like an app
// that installs it. Without them everything still works, so the other tests wouldn't notice.
test('styles the admin panel', async ({ page }) => {
	await page.goto('/_/admin');

	const sidebar = await page.locator('[data-slot="sidebar"]').boundingBox();
	const table = await page.getByRole('table').boundingBox();
	if (!sidebar || !table) throw new Error('The sidebar or the table is not visible');

	expect(table.x - (sidebar.x + sidebar.width)).toBeCloseTo(48, 0);
	await expect(page.getByRole('columnheader', { name: 'Path' })).toBeVisible();

	await page.setViewportSize({ width: 390, height: 780 });
	await expect(page.getByRole('columnheader', { name: 'Path' })).toBeHidden();
});
