import { expect, test, type Page } from '@playwright/test';

// The showcase only gets the admin panel's styles through the package's styles.css, like an app
// that installs it. Without them everything still works, so the other tests wouldn't notice.
test('styles the admin panel', async ({ page }) => {
	await page.goto('/_/admin/pages');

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
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });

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

	test('the panel for SEO slides in from the edge, with its spinner in the middle', async ({
		page
	}) => {
		await page.route(/getSearchFocus/, async (route) => {
			await new Promise((resolve) => setTimeout(resolve, 1500));
			await route.continue();
		});
		await page.goto('/_/admin/collections/posts', { waitUntil: 'networkidle' });
		await page.getByRole('link', { name: 'Write it once', exact: true }).click();
		await expect(page.getByRole('textbox', { name: 'Body' })).toBeVisible();

		const panel = page.getByRole('group', { name: 'SEO' });
		// Looks at each frame, as it only takes half a second.
		const positions = page.evaluate(
			() =>
				new Promise<{ left: number; overflow: number; opacity: string }[]>((resolve) => {
					const seen: { left: number; overflow: number; opacity: string }[] = [];
					const look = () => {
						const close = document.querySelector('[aria-label="Close the SEO panel"]');
						const panel = close?.closest('[role=group]');
						if (panel) {
							const root = document.documentElement;
							seen.push({
								left: panel.getBoundingClientRect().left,
								overflow: root.scrollWidth - root.clientWidth,
								opacity: getComputedStyle(panel).opacity
							});
						}
						if (performance.now() > end) resolve(seen);
						else requestAnimationFrame(look);
					};
					const end = performance.now() + 1400;
					look();
				})
		);
		await page.getByRole('button', { name: 'SEO', exact: true }).click();
		const seen = await positions;
		const [start, end] = [seen[0].left, seen.at(-1)!.left];
		expect(start - end).toBeGreaterThan(300);
		expect(seen.filter(({ left }) => left > end + 1 && left < start - 1).length).toBeGreaterThan(3);
		// The page doesn't scroll sideways in the meantime, and the panel doesn't fade.
		expect(seen.every(({ overflow, opacity }) => overflow === 0 && opacity === '1')).toBe(true);

		const spinner = await panel.locator('[data-slot=spinner]').first().boundingBox();
		const box = await panel.boundingBox();
		if (!spinner || !box) throw new Error('The panel or its spinner is not visible');
		expect(spinner.x + spinner.width / 2).toBeCloseTo(box.x + box.width / 2, 0);
	});

	for (const [editor, width, list, link, label] of [
		['a page', 1600, '/_/admin/pages', '/about', 'Hero'],
		// The panel takes the place of the list of blocks here.
		['a page in a smaller window', 1280, '/_/admin/pages', '/about', 'Hero'],
		['an item', 1280, '/_/admin/collections/lessons', 'Nest your pages', 'Lesson']
	] as const) {
		test(`the form of ${editor} makes room for the panel for SEO`, async ({ page }) => {
			await page.setViewportSize({ width, height: 900 });
			await page.goto(list, { waitUntil: 'networkidle' });
			await page.getByRole('link', { name: link, exact: true }).click();
			const form = page.getByRole('region', { name: label, exact: true });
			await expect(form).toBeVisible();

			/** Where the edges of the form are in each frame, from the click until it stays there. */
			const move = (name: string) =>
				form.evaluate(async (element, name) => {
					const look = () => {
						const { left, right } = element.getBoundingClientRect();
						const panel = document.querySelector('section[aria-label=SEO]');
						return { left, right, panel: panel?.getBoundingClientRect().left };
					};
					const frames = [look()];
					const buttons = [...document.querySelectorAll('button')];
					buttons.find((button) => button.textContent?.trim() === name)?.click();
					const end = performance.now() + 1200;
					while (performance.now() < end) {
						await new Promise(requestAnimationFrame);
						frames.push(look());
					}
					return frames;
				}, name);

			for (let times = 0; times < 2; times++) {
				const frames = await move('SEO');
				const [first, last] = [frames[0], frames.at(-1)!];
				const edge = first.right === last.right ? 'left' : 'right';
				expect(first[edge]).not.toBe(last[edge]);
				const [low, high] = [first[edge], last[edge]].sort((a, b) => a - b);
				const between = frames.filter((frame) => frame[edge] > low + 1 && frame[edge] < high - 1);
				expect(between.length).toBeGreaterThan(3);
				// The space between the two stays the same.
				const gaps = frames.flatMap(({ panel, right }) => (panel ? [panel - right] : []));
				if (!times) expect(gaps.length).toBeGreaterThan(3);
				for (const gap of gaps) expect(Math.abs(gap - 24)).toBeLessThan(0.5);
				// It never jumps past where it was or goes to.
				expect(Math.min(...frames.map((frame) => frame[edge]))).toBeGreaterThanOrEqual(low - 1);
				expect(Math.max(...frames.map((frame) => frame[edge]))).toBeLessThanOrEqual(high + 1);
			}
		});
	}
});

test('scrolls only the fields of a long dialog', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 600 });
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'New page' }).click();
	const dialog = page.getByRole('dialog', { name: 'New Page' });
	await expect(dialog.getByRole('button', { name: 'Create page' })).toBeInViewport({ ratio: 1 });
	expect(await dialog.evaluate((element) => element.scrollHeight - element.clientHeight)).toBe(0);

	await dialog.getByText('Show in search engines').scrollIntoViewIfNeeded();
	await expect(dialog.getByRole('heading', { name: 'New Page' })).toBeInViewport({ ratio: 1 });
});
