import { expect, test, type Page } from '@playwright/test';

// The showcase only gets the admin panel's styles through the package's styles.css, like an app
// that installs it. Without them everything still works, so the other tests wouldn't notice.
test('styles the admin panel', async ({ page }) => {
	await page.goto('/_/admin');

	const sidebar = await page.locator('[data-slot="sidebar"]').boundingBox();
	const table = await page.getByRole('table').boundingBox();
	if (!sidebar || !table) throw new Error('The sidebar or the table is not visible');

	expect(table.x - (sidebar.x + sidebar.width)).toBeCloseTo(24, 0);
	await expect(page.getByRole('columnheader', { name: 'Status' })).toBeVisible();
	await expect(page.getByRole('columnheader', { name: 'Title' })).toBeVisible();
	await expect(page.getByRole('cell', { name: 'About', exact: true })).toBeVisible();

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

test.describe('with animations', () => {
	test.use({ contextOptions: { reducedMotion: 'no-preference' } });

	/** What moved or faded inside the forms since the page started to load. */
	async function watchForms(page: Page) {
		await page.addInitScript(() => {
			const seen: string[] = [];
			Object.assign(window, { seen });
			for (const type of ['transitionrun', 'animationstart'] as const) {
				document.addEventListener(type, (event) => {
					const element = event.target as Element;
					// The placeholder of rich text shimmers, and the spinners of buttons are hidden.
					if (element.closest('[data-slot=skeleton], [data-slot=spinner]')) return;
					if (!element.closest('main section')) return;
					const name = event instanceof AnimationEvent ? event.animationName : event.propertyName;
					seen.push(`${element.tagName} ${name}`);
				});
			}
		});
		return () => page.evaluate(() => (window as unknown as { seen: string[] }).seen);
	}

	test('fields are simply there when an editor loads', async ({ page }) => {
		const seen = await watchForms(page);

		await page.goto('/_/admin/collections/posts', { waitUntil: 'networkidle' });
		await page.getByRole('link', { name: 'Write it once', exact: true }).click();
		await expect(page.getByRole('textbox', { name: 'Body' })).toBeVisible();
		await page.waitForTimeout(300);
		expect(await seen()).toEqual([]);

		await page.reload({ waitUntil: 'networkidle' });
		await expect(page.getByRole('textbox', { name: 'Body' })).toBeVisible();
		await page.waitForTimeout(300);
		expect(await seen()).toEqual([]);

		await page.goto('/_/admin/layouts/main', { waitUntil: 'networkidle' });
		const section = page.getByRole('main').locator('[data-slot=collapsible-trigger]').first();
		await expect(section).toBeVisible();
		await page.waitForTimeout(300);
		expect(await seen()).toEqual([]);

		// Lists still open with an animation when they are unfolded.
		await section.click();
		await expect(section).toHaveAttribute('aria-expanded', 'false');
		await page.waitForTimeout(600);
		expect(await seen()).not.toContain('DIV enter');
		await section.click();
		await expect.poll(seen).toContain('DIV enter');
	});
});

test('scrolls only the fields of a long dialog', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 600 });
	await page.goto('/_/admin', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'New page' }).click();
	const dialog = page.getByRole('dialog', { name: 'New page' });
	await expect(dialog.getByRole('button', { name: 'Create page' })).toBeInViewport({ ratio: 1 });
	expect(await dialog.evaluate((element) => element.scrollHeight - element.clientHeight)).toBe(0);

	await dialog.getByText('Show in search engines').scrollIntoViewIfNeeded();
	await expect(dialog.getByRole('heading', { name: 'New page' })).toBeInViewport({ ratio: 1 });
});
