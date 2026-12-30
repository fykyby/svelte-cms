import type { Locator, Page } from '@playwright/test';

/** Drags an item by its handle to the place of another one. */
export async function drag(page: Page, from: Locator, to: Locator) {
	// Waits until nothing covers it, such as a menu that is closing.
	await from.getByRole('button', { name: /^Move/ }).first().hover();
	const start = await from.boundingBox();
	const target = await to.boundingBox();
	if (!start || !target) throw new Error('Nothing to drag to');

	// Past its middle, which is where they change places.
	const y = target.y > start.y ? target.y + target.height - 4 : target.y + 4;
	await page.mouse.down();
	await page.mouse.move(target.x + 20, y, { steps: 8 });
	await page.mouse.up();
}
