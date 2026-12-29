import type { Locator, Page } from '@playwright/test';

/** Drags an item by its handle until it is over another one. */
export async function drag(page: Page, from: Locator, to: Locator) {
	// Waits until nothing covers it, such as a menu that is closing.
	await from.getByRole('button', { name: /^Move/ }).first().hover();
	const target = await to.boundingBox();
	if (!target) throw new Error('Nothing to drag to');

	await page.mouse.down();
	await page.mouse.move(target.x + 20, target.y + target.height / 2, { steps: 8 });
	await page.mouse.up();
}
