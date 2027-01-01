import { expect, test, type Locator, type Page } from '@playwright/test';
import sharp from 'sharp';
import { linkInput, typeLink } from './link.js';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const body = (page: Page) => page.getByRole('textbox', { name: 'Body' });
const tool = (page: Page, name: string) =>
	page.getByRole('toolbar', { name: 'Format Body' }).getByRole('button', { name, exact: true });

async function createArticle(page: Page, path: string) {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await button(page, 'New page').click();
	await page.getByLabel('Title').fill('Post');
	await page.getByLabel('Path').fill(path);
	await button(page, 'Create page').click();
	await button(page, 'Add block').click();
	await page.getByRole('option', { name: 'Article', exact: true }).click();
	await expect(body(page)).toBeVisible();
}

async function save(page: Page) {
	await button(page, 'Save').click();
	// The button is also disabled while it is saving.
	await expect(page.getByText('Draft saved').last()).toBeVisible();
	await expect(button(page, 'Save')).toBeDisabled();
}

async function publish(page: Page) {
	await button(page, 'Publish').click();
	await button(page, 'Publish page').click();
	await expect(page.getByText('is live')).toBeVisible();
}

async function pickNewImage(page: Page, name: string, width = 800) {
	const picture = {
		create: { width, height: 400, channels: 3, background: '#336699' }
	} as const;
	await page.getByLabel(/Drop images here/).setInputFiles({
		name: `${name}.png`,
		mimeType: 'image/png',
		buffer: await sharp(picture).png().toBuffer()
	});
	await page
		.getByRole('list', { name: 'Library' })
		.getByRole('button', { name, exact: true })
		.click();
}

test('formats text, and shows it the same on the page', async ({ page }) => {
	await createArticle(page, '/rich-format');
	await button(page, 'Save').click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await button(page, 'Publish').click();
	await expect(page.getByText('This field is required')).toBeVisible();
	await expect(body(page)).toBeFocused();

	await tool(page, 'Heading').click();
	await expect(tool(page, 'Heading')).toHaveAttribute('aria-pressed', 'true');
	await page.keyboard.type('Big news');
	await page.keyboard.press('Enter');
	await expect(page.getByText('This field is required')).toBeHidden();
	await page.keyboard.type('Some ');
	await tool(page, 'Bold').click();
	await page.keyboard.type('bold');
	await tool(page, 'Bold').click();
	await page.keyboard.type(' text, and ');

	// A link without any text selected asks for its text.
	const dialog = page.getByRole('dialog');
	await page.keyboard.press('Control+k');
	await dialog.getByLabel('Text').fill('a link');
	await typeLink(dialog, 'javascript:alert(1)', 'Leads to');
	await button(page, 'Add link').click();
	await expect(dialog.getByRole('alert')).toContainText('Start with /');
	await linkInput(dialog, 'Leads to').fill('/about');
	await button(page, 'Add link').click();
	await expect(dialog).toBeHidden();
	await expect(body(page)).toBeFocused();
	await page.keyboard.type(' after it');
	await page.keyboard.press('Enter');

	await tool(page, 'Bulleted list').click();
	await page.keyboard.type('First');
	await page.keyboard.press('Enter');
	await page.keyboard.type('Second');
	await save(page);
	await publish(page);

	await page.goto('/rich-format', { waitUntil: 'networkidle' });
	await expect(page.getByRole('heading', { name: 'Big news', level: 2 })).toBeVisible();
	const text = page.locator('p', { hasText: 'Some' });
	expect(await text.innerHTML().then((html) => html.replace(/<!--.*?-->/g, ''))).toBe(
		'Some <strong>bold</strong> text, and <a href="/about">a link</a> after it'
	);
	await expect(page.locator('ul > li', { hasText: /^(First|Second)$/ })).toHaveText([
		'First',
		'Second'
	]);
	await page.getByRole('link', { name: 'a link' }).click();
	await expect(page).toHaveURL('/about');
});

test('puts images between the text', async ({ page, request }) => {
	await createArticle(page, '/rich-images');
	await body(page).click();
	await page.keyboard.type('Before');
	await page.keyboard.press('Enter');
	await tool(page, 'Add image').click();
	await pickNewImage(page, 'rich-first');
	await expect(page.getByRole('dialog')).toBeHidden();
	await expect(body(page).locator('img')).toHaveCount(1);
	await button(page, 'Add caption').click();
	await expect(body(page).getByLabel('Caption')).toBeFocused();
	await body(page).getByLabel('Caption').pressSequentially('A blue wall');
	await expect(body(page).getByLabel('Caption')).toHaveValue('A blue wall');
	await expect(body(page).getByLabel('Caption')).toBeFocused();
	await body(page).locator('p').last().click();
	await page.keyboard.type('After');
	await save(page);
	await publish(page);

	const html = async () =>
		(await (await request.get('/rich-images')).text()).replace(/<!--.*?-->/g, '');
	expect(await html()).toMatch(
		/<p>Before<\/p>\s*<figure[^>]*><img[^>]*srcset="[^"]*320\.webp 320w[^>]*>\s*<figcaption>A blue wall<\/figcaption><\/figure>\s*<p>After<\/p>/
	);

	// Opening it, and clicking in it, isn't a change.
	await page.reload({ waitUntil: 'networkidle' });
	await expect(body(page).getByLabel('Caption')).toHaveValue('A blue wall');
	await body(page).locator('p').first().click();
	await expect(button(page, 'Save')).toBeDisabled();

	await button(page, 'Change image').click();
	await pickNewImage(page, 'rich-second');
	await page.getByRole('alertdialog').getByRole('button', { name: 'Change image' }).click();
	await expect(page.getByRole('dialog')).toBeHidden();
	await expect(button(page, 'Save')).toBeEnabled();
	await expect(body(page).getByLabel('Caption')).toHaveValue('A blue wall');
	await save(page);

	// The library knows about images inside of text.
	await page.goto('/_/admin/media?search=rich-second', { waitUntil: 'networkidle' });
	await page
		.getByRole('list', { name: 'Library' })
		.getByRole('button', { name: 'rich-second', exact: true })
		.click();
	await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByRole('alertdialog')).toContainText('It is used in /rich-images');
	await button(page, 'Delete image').click();
	await expect(page.getByRole('alertdialog')).toBeHidden();

	await page.goto('/_/admin/pages?search=rich-images', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: '/rich-images' }).click();
	await expect(body(page)).toContainText('This image was deleted.');
	await button(page, 'Remove image').click();
	await expect(body(page).locator('figure')).toHaveCount(0);
	await expect(body(page)).toContainText('After');
});

test('puts images next to each other', async ({ page }) => {
	const cards = body(page).locator('figure');
	const beside = async (index: number, name: string, width: number) => {
		await cards.nth(index).getByRole('button', { name: 'Add image beside' }).click();
		await pickNewImage(page, name, width);
		await expect(page.getByRole('dialog')).toBeHidden();
	};
	await createArticle(page, '/rich-row');
	await tool(page, 'Add image').click();
	await pickNewImage(page, 'row-one', 800);
	await expect(page.getByRole('dialog')).toBeHidden();
	await beside(0, 'row-two', 300);
	await expect(cards).toHaveCount(2);
	const top = async (index: number) => (await cards.nth(index).boundingBox())?.y;
	expect(await top(0)).toBe(await top(1));

	await beside(1, 'row-three', 400);
	await expect(cards).toHaveCount(3);
	await expect(button(page, 'Add image beside')).toHaveCount(0);
	await button(page, 'Add caption').first().click();
	await page.keyboard.type('The first one');
	await save(page);
	await publish(page);

	// Equally high on the page, but below each other on a phone.
	const visitor = await page.context().newPage();
	await visitor.goto('/rich-row', { waitUntil: 'networkidle' });
	const images = visitor.locator('figure img');
	await expect(images).toHaveCount(3);
	const boxes = () =>
		images.evaluateAll((all) =>
			all.map((element) => {
				const { x, y, width, height } = element.getBoundingClientRect();
				return { x, y, width, height };
			})
		);
	await expect(images.first()).toHaveAttribute('sizes', /^\(min-width: 688px\) 367px, /);
	const wide = await boxes();
	for (const { y, height } of wide) {
		expect(y).toBeCloseTo(wide[0]?.y ?? 0, 0);
		expect(Math.abs(height - (wide[0]?.height ?? 0))).toBeLessThan(2);
		expect(height).toBeGreaterThan(50);
	}
	await visitor.setViewportSize({ width: 390, height: 800 });
	const small = await boxes();
	expect(new Set(small.map(({ x }) => x)).size).toBe(1);
	expect(new Set(small.map(({ y }) => y)).size).toBe(3);
	await visitor.close();

	// Opening it isn't a change. A new image goes below a selected one, and the last two images that are
	// removed leave no row behind.
	await page.reload({ waitUntil: 'networkidle' });
	await expect(cards).toHaveCount(3);
	await cards.nth(2).locator('img').click();
	await expect(button(page, 'Save')).toBeDisabled();
	await tool(page, 'Add image').click();
	await page
		.getByRole('list', { name: 'Library' })
		.getByRole('button', { name: 'row-one', exact: true })
		.click();
	await expect(cards).toHaveCount(4);
	await expect(body(page).locator('[data-image-row] figure')).toHaveCount(3);
	await expect(page.getByRole('dialog')).toBeHidden();

	await cards.nth(1).locator('img').click();
	await page.keyboard.press('Backspace');
	await expect(cards).toHaveCount(3);
	await cards.nth(1).getByRole('button', { name: 'Remove image' }).click();
	await expect(cards).toHaveCount(2);
	await expect(body(page).locator('[data-image-row]')).toHaveCount(0);
	await expect(cards.first().getByLabel('Caption')).toHaveValue('The first one');
	await page.keyboard.press('Control+z');
	await expect(body(page).locator('[data-image-row]')).toHaveCount(1);
});

/** Drags an image, from and to a part of it and another element, from 0 to 1. */
async function dragImage(
	page: Page,
	[from, fromX, fromY]: [Locator, number, number],
	[to, toX, toY]: [Locator, number, number],
	check?: () => Promise<void>
) {
	await from.hover();
	const start = await from.boundingBox();
	const end = await to.boundingBox();
	if (!start || !end) throw new Error('Nothing to drag');
	await page.mouse.move(start.x + start.width * fromX, start.y + start.height * fromY);
	await page.mouse.down();
	await page.mouse.move(end.x + end.width * toX, end.y + end.height * toY, { steps: 8 });
	await check?.();
	await page.mouse.up();
}

test('puts an image beside another one wherever it is dropped on it', async ({ page }) => {
	const cards = body(page).locator('figure');
	const inRow = body(page).locator('[data-image-row] figure');
	const widths = () =>
		cards.locator('img').evaluateAll((all) => all.map((image) => image.getAttribute('width')));

	await page.setViewportSize({ width: 1280, height: 1400 });
	await createArticle(page, '/rich-drop');
	for (const width of [800, 900]) {
		await tool(page, 'Add image').click();
		await pickNewImage(page, `drop-${width}`, width);
		await expect(page.getByRole('dialog')).toBeHidden();
	}
	await expect(cards).toHaveCount(2);
	await save(page);

	/** Each starts with the saved images, one below the other. */
	const cases: {
		from: number;
		grab: [number, number];
		drop: [number, number];
		result: string[];
		row: boolean;
	}[] = [
		{ from: 1, grab: [0.5, 0.4], drop: [0.45, 0.5], result: ['900', '800'], row: true },
		{ from: 1, grab: [0.5, 0.4], drop: [0.55, 0.5], result: ['800', '900'], row: true },
		{ from: 0, grab: [0.5, 0.4], drop: [0.45, 0.5], result: ['800', '900'], row: true },
		{ from: 0, grab: [0.5, 0.4], drop: [0.55, 0.5], result: ['900', '800'], row: true },
		// By the part with its buttons.
		{ from: 0, grab: [0.1, 0.95], drop: [0.9, 0.5], result: ['900', '800'], row: true },
		// Close to the edges, it goes above or below.
		{ from: 1, grab: [0.5, 0.4], drop: [0.5, 0.05], result: ['900', '800'], row: false },
		{ from: 0, grab: [0.5, 0.4], drop: [0.5, 0.95], result: ['900', '800'], row: false }
	];
	for (const { from, grab, drop, result, row } of cases) {
		await page.reload({ waitUntil: 'networkidle' });
		await expect(cards.locator('img')).toHaveCount(2);
		// The other one is selected, which must not be the one that is dragged.
		await cards
			.nth(1 - from)
			.locator('img')
			.click();
		await dragImage(page, [cards.nth(from), ...grab], [cards.nth(1 - from), ...drop]);
		await expect(inRow).toHaveCount(row ? 2 : 0);
		await expect.poll(widths).toEqual(result);
	}
});

test('drags images into rows and out of them', async ({ browser, page }) => {
	const cards = body(page).locator('figure');
	const inRow = body(page).locator('[data-image-row] figure');
	const names = () =>
		cards.locator('img').evaluateAll((all) => all.map((image) => image.getAttribute('width')));

	const drag = (from: Locator, to: Locator, x: number, y: number, check?: () => Promise<void>) =>
		dragImage(page, [from, 0.5, 0.4], [to, x, y], check);

	await page.setViewportSize({ width: 1280, height: 1400 });
	await createArticle(page, '/rich-drag');
	await body(page).click();
	await page.keyboard.type('Text');
	await page.keyboard.press('Enter');
	await tool(page, 'Add image').click();
	await pickNewImage(page, 'drag-one', 800);
	await expect(page.getByRole('dialog')).toBeHidden();
	await cards.first().getByRole('button', { name: 'Add image beside' }).click();
	await pickNewImage(page, 'drag-two', 2000);
	await expect(inRow).toHaveCount(2);
	await expect(page.getByRole('dialog')).toBeHidden();
	expect(await names()).toEqual(['800', '2000']);

	// The files fit the size of the cards. A browser keeps a larger one that it already has, so this
	// needs another one.
	await save(page);
	const storageState = await page.context().storageState();
	const fresh = await browser.newContext({ storageState });
	const other = await fresh.newPage();
	await other.goto(page.url(), { waitUntil: 'networkidle' });
	await expect(button(other, 'Add image beside')).toHaveCount(2);
	const loaded = () =>
		body(other)
			.locator('figure img')
			.evaluateAll((all) =>
				all.map((image) => /(\d+)\.webp$/.exec((image as HTMLImageElement).currentSrc)?.[1])
			);
	await expect.poll(loaded).toEqual(['320', '320']);
	await fresh.close();

	// Out of the row, which leaves no row, and back into one on the other side.
	const text = body(page).locator('p').first();
	await drag(cards.nth(1), text, 0.5, 0.1);
	await expect(inRow).toHaveCount(0);
	expect(await names()).toEqual(['2000', '800']);
	await drag(cards.nth(1), cards.nth(0), 0.1, 0.5, async () => {
		await expect(body(page).locator('[data-drop-side="left"]')).toHaveCount(1);
		await expect(page.locator('.drop-line')).toBeHidden();
	});
	await expect(inRow).toHaveCount(2);
	await expect(cards).toHaveCount(2);
	await expect(body(page).locator('[data-drop-side]')).toHaveCount(0);
	expect(await names()).toEqual(['800', '2000']);

	// Within the row.
	await drag(cards.nth(0), cards.nth(1), 0.9, 0.5);
	await expect.poll(names).toEqual(['2000', '800']);
	await expect(inRow).toHaveCount(2);

	// A full row takes no more, so the image goes below it.
	await cards.first().getByRole('button', { name: 'Add image beside' }).click();
	await pickNewImage(page, 'drag-three', 400);
	await expect(page.getByRole('dialog')).toBeHidden();
	await tool(page, 'Add image').click();
	await pickNewImage(page, 'drag-four', 600);
	await expect(page.getByRole('dialog')).toBeHidden();
	await expect(cards).toHaveCount(4);
	await expect(inRow).toHaveCount(3);
	const single = cards.filter({ has: page.locator('img[width="600"]') });
	await drag(single, cards.nth(1), 0.5, 0.1, async () => {
		await expect(body(page).locator('[data-image-row][data-drop-side="top"]')).toHaveCount(1);
	});
	await expect.poll(names).toEqual(['600', '2000', '400', '800']);
	await expect(inRow).toHaveCount(3);

	// Clicking somewhere else hides the outline of the selected image.
	const outline = () => single.evaluate((element) => getComputedStyle(element).outlineStyle);
	await single.locator('img').click();
	expect(await outline()).toBe('solid');
	await page.getByRole('heading', { name: 'Article', level: 2 }).click();
	expect(await outline()).toBe('none');
});

test('the toolbar works with the keyboard, and stays in view', async ({ page }) => {
	await createArticle(page, '/rich-keyboard');
	await body(page).click();
	await page.keyboard.press('Shift+Tab');
	await expect(tool(page, 'Bold')).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await expect(tool(page, 'Italic')).toBeFocused();
	await page.keyboard.press('End');
	await expect(tool(page, 'Add image')).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(body(page)).toBeFocused();

	for (let line = 0; line < 40; line += 1) await page.keyboard.press('Enter');
	await page.keyboard.type('The end');
	await expect(page.getByText('The end').last()).toBeInViewport();
	await expect(tool(page, 'Bold')).toBeInViewport({ ratio: 1 });
});

test('visitors do not download the editor', async ({ page }) => {
	const scripts: Promise<string>[] = [];
	page.on('response', (response) => {
		if (response.request().resourceType() === 'script') scripts.push(response.text());
	});
	await page.goto('/about', { waitUntil: 'networkidle' });
	const code = await Promise.all(scripts);
	expect(code.length).toBeGreaterThan(0);
	expect(code.filter((text) => text.includes('ProseMirror'))).toHaveLength(0);
});
