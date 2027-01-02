import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { typeLink } from './link.js';
import { signLink } from '../src/lib/server/media/signed-links.js';
import { admin, secret } from './login.js';

/** Noise doesn't compress, so this is also a large upload. */
const photo = (width: number, height: number) =>
	sharp({
		create: {
			width,
			height,
			channels: 3,
			background: '#808080',
			noise: { type: 'gaussian', mean: 128, sigma: 40 }
		}
	})
		.jpeg({ quality: 95 })
		.toBuffer();

const thumbnail = (page: Page, name: string) =>
	page.getByRole('list', { name: 'Library' }).getByRole('button', { name, exact: true });

async function openMedia(page: Page) {
	await page.goto('/_/admin/media', { waitUntil: 'networkidle' });
}

async function upload(page: Page, files: { name: string; mimeType: string; buffer: Buffer }[]) {
	// The picker already has the drop area.
	const open = page.getByRole('button', { name: 'Upload files' });
	if (await open.isVisible()) await open.click();
	await page.getByLabel(/Drop (images|files) here/).setInputFiles(files);
}

test('converts images, and says which uploads failed', async ({ page, request }) => {
	await openMedia(page);
	const large = await photo(2000, 1500);
	expect(large.byteLength).toBeGreaterThan(1024 * 1024);

	await upload(page, [
		{ name: 'upload-large.jpg', mimeType: 'image/jpeg', buffer: large },
		{ name: 'upload-broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('nonsense') },
		{ name: 'upload-small.png', mimeType: 'image/png', buffer: await photo(300, 200) },
		{ name: 'upload-empty.txt', mimeType: 'text/plain', buffer: Buffer.alloc(0) }
	]);

	const uploads = page.getByRole('list', { name: 'Uploads' }).getByRole('listitem');
	await expect(uploads).toHaveCount(2, { timeout: 15_000 });
	await expect(uploads.filter({ hasText: 'broken' })).toContainText('could not be read');
	await expect(uploads.filter({ hasText: 'upload-empty' })).toContainText('empty');
	await page.getByRole('button', { name: 'Dismiss upload-broken.jpg' }).click();
	await expect(uploads).toHaveCount(1);
	await page.keyboard.press('Escape');
	await expect(thumbnail(page, 'upload-small')).toBeVisible();

	const srcset = await thumbnail(page, 'upload-large').locator('img').getAttribute('srcset');
	expect(srcset?.match(/ \d+w/g)).toEqual([' 320w', ' 640w', ' 960w', ' 1280w', ' 2000w']);
	const response = await request.get(srcset?.split(' ')[0] ?? '');
	expect(response.headers()['content-type']).toBe('image/webp');
	expect((await sharp(await response.body()).metadata()).width).toBe(320);
});

test('names, finds and deletes an image', async ({ page, request }) => {
	await openMedia(page);
	await upload(page, [
		{ name: 'edit-me.jpg', mimeType: 'image/jpeg', buffer: await photo(400, 300) }
	]);
	await expect(thumbnail(page, 'edit-me')).toContainText(/WebP\s*\d+ KB\s*400 × 300/);
	await thumbnail(page, 'edit-me').click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toContainText('KB for all sizes');
	await expect(dialog).toContainText('400 × 300');
	await dialog.getByLabel('Name').fill('Harbour 100%');
	await dialog.getByLabel('Alt text').fill('Boats in the evening');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(thumbnail(page, 'Harbour 100%')).toBeVisible();

	const search = page.getByRole('searchbox');
	for (const text of ['harbour', '100%', 'BOATS']) {
		await search.fill(text);
		await expect(page.getByRole('list', { name: 'Library' }).getByRole('listitem')).toHaveCount(1);
		await expect(thumbnail(page, 'Harbour 100%')).toBeVisible();
	}
	await search.fill('100_');
	await expect(page.getByText('No files found.')).toBeVisible();
	await search.fill('');

	// Decoration has no alt text.
	await thumbnail(page, 'Harbour 100%').click();
	await dialog.getByRole('switch', { name: 'Only decoration' }).click();
	await expect(dialog.getByLabel('Alt text')).toBeHidden();
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog).toBeHidden();
	await thumbnail(page, 'Harbour 100%').click();
	await expect(dialog.getByRole('switch', { name: 'Only decoration' })).toBeChecked();
	await dialog.getByRole('switch', { name: 'Only decoration' }).click();
	await expect(dialog.getByLabel('Alt text')).toHaveValue('');
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();

	const src = (await thumbnail(page, 'Harbour 100%').locator('img').getAttribute('src')) ?? '';
	expect((await request.get(src)).status()).toBe(200);
	await thumbnail(page, 'Harbour 100%').click();
	await dialog.getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByText("It isn't used anywhere")).toBeVisible();
	await page.getByRole('button', { name: 'Delete image' }).click();
	await expect(thumbnail(page, 'Harbour 100%')).toBeHidden();
	expect((await request.get(src)).status()).toBe(404);
});

test('asks before another image takes the place of one', async ({ page }) => {
	await openMedia(page);
	const buffer = await photo(40, 30);
	await upload(page, [
		{ name: 'swap-old.jpg', mimeType: 'image/jpeg', buffer },
		{ name: 'swap-new.jpg', mimeType: 'image/jpeg', buffer }
	]);
	await expect(page.getByText('Upload finished')).toBeVisible();
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'New page' }).click();
	await page.getByLabel('Title').fill('Swap');
	await page.getByLabel('Path').fill('/swap');
	await page.getByRole('button', { name: 'Create page' }).click();
	await page.getByRole('button', { name: 'Add block' }).click();
	await page.getByRole('option', { name: 'Hero', exact: true }).click();

	const field = page.getByRole('group', { name: 'Image' });
	const picker = page.getByRole('dialog', { name: 'Choose an image' });
	const question = page.getByRole('alertdialog');
	const pick = (name: string) => picker.getByRole('button', { name, exact: true }).click();
	await field.getByRole('button', { name: 'Choose image' }).click();
	await pick('swap-old');
	await expect(picker).toBeHidden();
	await expect(field).toContainText('swap-old');

	// The same one again changes nothing, so there is nothing to ask.
	await field.getByRole('button', { name: 'Edit' }).click();
	await pick('swap-old');
	await expect(picker).toBeHidden();

	await field.getByRole('button', { name: 'Edit' }).click();
	await pick('swap-new');
	await expect(question).toContainText('“swap-new” will be used here instead');
	await question.getByRole('button', { name: 'Cancel' }).click();
	await expect(question).toBeHidden();
	await expect(picker).toBeVisible();
	await pick('swap-new');
	await question.getByRole('button', { name: 'Change image' }).click();
	await expect(question).toBeHidden();
	await expect(picker).toBeHidden();
	await expect(field).toContainText('swap-new');
});

test('refuses files over the limit of the app, in the browser and on the server', async ({
	page
}) => {
	const large = [
		{ name: 'too-large.txt', mimeType: 'text/plain', buffer: Buffer.alloc(9 * 1024 * 1024, 'a') }
	];
	const failed = page.getByRole('list', { name: 'Uploads' }).getByRole('listitem');
	await openMedia(page);
	await upload(page, large);
	await expect(page.getByText('up to 8 MB each')).toBeVisible();
	await expect(failed).toContainText('Use a file of up to 8 MB');

	// Without the check in the browser, the server itself refuses the request.
	const response = await page.request.post('/_/admin/media', {
		headers: { origin: 'http://localhost:4173', 'content-type': 'application/octet-stream' },
		data: large[0].buffer
	});
	expect(response.status()).toBe(413);
});

test('shows an image in a block, also after it was deleted', async ({ page, request }) => {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'New page' }).click();
	await page.getByLabel('Title').fill('Picture');
	await page.getByLabel('Path').fill('/picture');
	await page.getByRole('button', { name: 'Create page' }).click();
	await page.getByRole('button', { name: 'Add block' }).click();
	await page.getByRole('option', { name: 'Hero', exact: true }).click();
	const hero = page.getByRole('region', { name: 'Hero', exact: true });
	await hero.getByLabel('Title').fill('With a picture');

	const field = hero.getByRole('group', { name: 'Image' });
	await field.getByRole('button', { name: 'Choose image' }).click();
	await upload(page, [
		{ name: 'in-a-block.jpg', mimeType: 'image/jpeg', buffer: await photo(800, 400) }
	]);
	await thumbnail(page, 'in-a-block').click();
	await expect(field).toContainText('in-a-block');
	const question = page.getByRole('alertdialog');
	await field.getByRole('button', { name: 'Remove' }).click();
	await question.getByRole('button', { name: 'Cancel' }).click();
	await expect(field).toContainText('in-a-block');
	await field.getByRole('button', { name: 'Remove' }).click();
	await question.getByRole('button', { name: 'Remove image' }).click();
	await expect(field.getByRole('button', { name: 'Choose image' })).toBeVisible();
	await field.getByRole('button', { name: 'Choose image' }).click();
	await thumbnail(page, 'in-a-block').click();

	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	await page.getByRole('button', { name: 'Publish page' }).click();
	await expect(page.getByText('Published', { exact: true })).toBeVisible();

	const html = await (await request.get('/picture')).text();
	expect(html).toMatch(/<img[^>]*srcset="\/_\/media\/public\/[\da-f-]+\/320\.webp 320w/);
	expect(html).toMatch(/<img[^>]*width="800"/);

	await openMedia(page);
	await thumbnail(page, 'in-a-block').click();
	await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByText('It is used in /picture')).toBeVisible();
	await page.getByRole('button', { name: 'Delete image' }).click();
	await expect(thumbnail(page, 'in-a-block')).toBeHidden();

	const after = await request.get('/picture');
	expect(after.status()).toBe(200);
	expect(await after.text()).toContain('With a picture');
	expect(await after.text()).not.toContain('/_/media/');

	await page.goto('/_/admin/pages?search=/picture', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: '/picture' }).click();
	await expect(field).toContainText('This image was deleted.');
});

test('the picker has fewer columns than the page, and only its files scroll', async ({ page }) => {
	const list = page.getByRole('list', { name: 'Library' });
	const columns = () =>
		list.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length);
	await openMedia(page);
	await upload(page, [
		{ name: 'columns.jpg', mimeType: 'image/jpeg', buffer: await photo(200, 100) }
	]);
	await expect(thumbnail(page, 'columns')).toBeVisible();
	expect(await columns()).toBe(4);

	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'New page' }).click();
	await page.getByLabel('Title').fill('Columns');
	await page.getByLabel('Path').fill('/columns');
	await page.getByRole('button', { name: 'Create page' }).click();
	await page.getByRole('button', { name: 'Add block' }).click();
	await page.getByRole('option', { name: 'Hero', exact: true }).click();
	await page.getByRole('button', { name: 'Choose image' }).click();
	await expect(list).toBeVisible();
	expect(await columns()).toBe(3);

	const search = page.locator('[data-slot="input-group"]', { has: page.getByRole('searchbox') });
	const panel = list.locator('..');
	const width = async (locator: typeof list) => (await locator.boundingBox())?.width;
	expect(await width(search)).toBe(await width(list));
	await page.setViewportSize({ width: 390, height: 780 });
	expect(await columns()).toBe(2);
	expect(await width(search)).toBe(await width(list));

	// The title and the search stay where they are.
	const scrolls = (locator: typeof list) =>
		locator.evaluate((element) => {
			element.scrollTo(0, 50);
			return element.scrollTop > 0;
		});
	expect(await scrolls(page.getByRole('dialog', { name: 'Choose an image' }))).toBe(false);
	expect(await scrolls(panel)).toBe(true);
	await expect(page.getByRole('heading', { name: 'Choose an image' })).toBeInViewport();
	await expect(search).toBeInViewport();
});

test('refuses uploads and changes once the session is gone', async ({ page, context }) => {
	const session = await context.cookies();
	const buffer = await photo(200, 200);
	await openMedia(page);
	await upload(page, [{ name: 'guarded.jpg', mimeType: 'image/jpeg', buffer }]);
	await expect(thumbnail(page, 'guarded')).toBeVisible();

	const actions = {
		upload: () => upload(page, [{ name: 'intruder.jpg', mimeType: 'image/jpeg', buffer }]),
		edit: async () => {
			await thumbnail(page, 'guarded').click();
			await context.clearCookies();
			await page.getByLabel('Name').fill('intruder');
			await page.getByRole('button', { name: 'Save' }).click();
		},
		delete: async () => {
			await thumbnail(page, 'guarded').click();
			await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
			await page.getByRole('button', { name: 'Delete image' }).waitFor();
			await context.clearCookies();
			await page.getByRole('button', { name: 'Delete image' }).click();
		}
	};

	for (const [name, action] of Object.entries(actions)) {
		await test.step(name, async () => {
			await openMedia(page);
			if (name === 'upload') await context.clearCookies();
			await action();
			await expect(page).toHaveURL('/_/admin/login');
			await context.addCookies(session);
		});
	}

	await openMedia(page);
	await expect(thumbnail(page, 'guarded')).toBeVisible();
	await expect(thumbnail(page, 'intruder')).toBeHidden();
});

const html = Buffer.from('<script>document.title = "taken over"</script>');

test('keeps other files as they are, and only lets them be downloaded', async ({
	page,
	request
}) => {
	await openMedia(page);
	await upload(page, [{ name: 'Cennik żółty.html', mimeType: 'text/html', buffer: html }]);
	const link = page.getByRole('link', { name: 'Download Cennik żółty.html' });
	const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
	expect(download.suggestedFilename()).toBe('Cennik żółty.html');

	const url = (await link.getAttribute('href')) ?? '';
	expect(url).toMatch(/^\/_\/media\/[\da-f-]+\/Cennik-zolty\.html$/);
	const response = await request.get(url);
	expect(await response.body()).toEqual(html);
	expect(response.headers()['content-disposition']).toMatch(/^attachment;/);
	expect(response.headers()['content-security-policy']).toContain('sandbox');
	expect(response.headers()['cache-control']).toBe('no-cache');

	await thumbnail(page, 'Cennik żółty.html').click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toContainText('HTML');
	await expect(dialog.getByLabel('Alt text')).toBeHidden();
	await dialog.getByLabel('Name').fill('Price list');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await thumbnail(page, 'Price list').click();
	await dialog.getByRole('button', { name: 'Delete' }).click();
	await page.getByRole('button', { name: 'Delete file' }).click();
	await expect(thumbnail(page, 'Price list')).toBeHidden();
	expect((await request.get(url)).status()).toBe(404);
});

test('links to a file in a block', async ({ page }) => {
	await openMedia(page);
	await upload(page, [
		{ name: 'brochure.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
		{ name: 'pick-photo.jpg', mimeType: 'image/jpeg', buffer: await photo(200, 200) }
	]);
	const link = page.getByRole('link', { name: 'Download brochure.pdf' });
	const url = (await link.getAttribute('href')) ?? '';

	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'New page' }).click();
	await page.getByLabel('Title').fill('Download');
	await page.getByLabel('Path').fill('/download');
	await page.getByRole('button', { name: 'Create page' }).click();

	// Only images can be chosen for an image.
	await page.getByRole('button', { name: 'Add block' }).click();
	await page.getByRole('option', { name: 'Hero', exact: true }).click();
	const hero = page.getByRole('region', { name: 'Hero', exact: true });
	await hero.getByLabel('Title').fill('Downloads');
	await hero.getByRole('button', { name: 'Choose image' }).click();
	await expect(thumbnail(page, 'pick-photo')).toBeVisible();
	await expect(thumbnail(page, 'brochure.pdf')).toBeHidden();
	await page.keyboard.press('Escape');
	await hero.getByRole('button', { name: 'Add to Buttons' }).click();
	await hero.getByLabel('Label').fill('Same file');
	await typeLink(hero, url);

	await page.getByRole('button', { name: 'Add block' }).click();
	await page.getByRole('option', { name: 'Call to action', exact: true }).click();
	const cta = page.getByRole('region', { name: 'Call to action', exact: true });
	await cta.getByLabel('Title').fill('Read more');
	await cta.getByRole('button', { name: 'Choose file' }).click();
	await thumbnail(page, 'brochure.pdf').click();
	await expect(cta.getByRole('group', { name: 'Download' })).toContainText('brochure.pdf');

	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	await page.getByRole('button', { name: 'Publish page' }).click();
	await expect(page.getByText('Published', { exact: true })).toBeVisible();

	await page.goto('/download', { waitUntil: 'networkidle' });
	for (const name of ['brochure.pdf', 'Same file']) {
		const [download] = await Promise.all([
			page.waitForEvent('download'),
			page.getByRole('link', { name }).click()
		]);
		expect(download.suggestedFilename()).toBe('brochure.pdf');
		await expect(page).toHaveURL('/download');
		await expect(page.getByRole('heading', { name: 'Downloads' })).toBeVisible();
	}
});

test('downloads the largest size of an image, and copies its link', async ({
	page,
	context,
	request
}) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await openMedia(page);
	await upload(page, [
		{ name: 'card photo.jpg', mimeType: 'image/jpeg', buffer: await photo(1500, 1000) }
	]);
	await expect(thumbnail(page, 'card photo')).toBeVisible();

	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('link', { name: 'Download card photo' }).click()
	]);
	expect(download.suggestedFilename()).toBe('card photo.webp');
	expect((await sharp(await download.path()).metadata()).width).toBe(1500);

	await page.getByRole('button', { name: 'Copy link to card photo' }).click();
	await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(download.url());
	const response = await request.get(download.url());
	expect(response.headers()['content-disposition']).toMatch(/^attachment;/);

	await page.getByRole('button', { name: 'Delete card photo' }).click();
	await page.getByRole('button', { name: 'Delete image' }).click();
	await expect(thumbnail(page, 'card photo')).toBeHidden();
});

test('replaces a file, and keeps its links working', async ({ page, request }) => {
	await openMedia(page);
	const text = (name: string, content: string) => ({
		name,
		mimeType: 'text/plain',
		buffer: Buffer.from(content)
	});
	await upload(page, [
		text('prices-2025.txt', 'old'),
		{ name: 'replace-photo.jpg', mimeType: 'image/jpeg', buffer: await photo(400, 200) }
	]);
	const download = page.getByRole('link', { name: 'Download prices-2025.txt' });
	const url = (await download.getAttribute('href')) ?? '';

	await page
		.getByLabel('Replacement for prices-2025.txt')
		.setInputFiles(text('prices-2026.txt', 'new'));
	await expect(page.getByText('File replaced')).toBeVisible();
	await expect(thumbnail(page, 'prices-2026.txt')).toBeVisible();
	await expect(thumbnail(page, 'prices-2025.txt')).toBeHidden();
	const response = await request.get(url);
	expect(await response.text()).toBe('new');
	expect(response.headers()['content-disposition']).toContain('prices-2026.txt');

	const image = thumbnail(page, 'replace-photo').locator('img');
	const before = (await image.getAttribute('src')) ?? '';
	const input = page.getByLabel('Replacement for replace-photo');
	await input.setInputFiles(text('not-a-photo.txt', 'text'));
	await expect(page.getByText('Replace it with a JPEG')).toBeVisible();
	expect((await request.get(before)).status()).toBe(200);

	await input.setInputFiles({
		name: 'other.jpg',
		mimeType: 'image/jpeg',
		buffer: await photo(600, 600)
	});
	await expect(page.getByText('Image replaced')).toBeVisible();
	await expect(thumbnail(page, 'replace-photo')).toContainText('600 × 600');
	expect(await image.getAttribute('src')).not.toBe(before);
	expect((await request.get(before)).status()).toBe(404);
});

test('keeps private files away from pages and visitors', async ({ page, request, playwright }) => {
	await openMedia(page);
	const dialog = page.getByRole('dialog');
	await upload(page, [
		{ name: 'shown-photo.jpg', mimeType: 'image/jpeg', buffer: await photo(200, 200) }
	]);
	await expect(thumbnail(page, 'shown-photo')).toBeVisible();
	await expect(dialog).toBeHidden();
	await page.getByRole('button', { name: 'Upload files' }).click();
	await dialog.getByRole('combobox', { name: 'Access' }).click();
	await page.getByRole('option', { name: 'Private' }).click();
	await expect(dialog).toContainText('Only for the admin panel');
	// Not with `upload`, which would open the dialog again.
	await page.getByLabel(/Drop files here/).setInputFiles([
		{ name: 'hidden-photo.jpg', mimeType: 'image/jpeg', buffer: await photo(200, 200) },
		{ name: 'hidden-text.txt', mimeType: 'text/plain', buffer: Buffer.from('secret') }
	]);
	await expect(thumbnail(page, 'hidden-photo')).toContainText('Private');
	await expect(thumbnail(page, 'hidden-text.txt')).toContainText('Private');

	// It would otherwise be logged in like the browser.
	const visitor = await playwright.request.newContext({
		baseURL: 'http://localhost:4173',
		storageState: { cookies: [], origins: [] }
	});
	const src = (await thumbnail(page, 'hidden-photo').locator('img').getAttribute('src')) ?? '';
	const url =
		(await page.getByRole('link', { name: 'Download hidden-text.txt' }).getAttribute('href')) ?? '';
	for (const address of [src, url]) {
		expect((await request.get(address)).status()).toBe(200);
		expect((await visitor.get(address)).status()).toBe(404);
	}
	// Unless the app's code gives them a link.
	const response = await visitor.get(signLink(secret, url, 1));
	expect(await response.text()).toBe('secret');
	expect((await visitor.get(signLink('another secret', url, 1))).status()).toBe(404);

	// A page can't choose it.
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'New page' }).click();
	await page.getByLabel('Title').fill('Hidden');
	await page.getByLabel('Path').fill('/hidden-files');
	await page.getByRole('button', { name: 'Create page' }).click();
	await page.getByRole('button', { name: 'Add block' }).click();
	await page.getByRole('option', { name: 'Hero', exact: true }).click();
	await page.getByRole('button', { name: 'Choose image' }).click();
	const picker = page.getByRole('dialog', { name: 'Choose an image' });
	await expect(thumbnail(page, 'shown-photo')).toBeVisible();
	await picker.getByRole('searchbox').fill('hidden-photo');
	await expect(picker.getByText('No images found.')).toBeVisible();

	// It can once it is public, and then it has to stay so.
	await openMedia(page);
	await thumbnail(page, 'hidden-photo').click();
	await dialog.getByRole('combobox', { name: 'Access' }).click();
	await page.getByRole('option', { name: 'Public' }).click();
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog).toBeHidden();
	await expect(thumbnail(page, 'hidden-photo')).not.toContainText('Private');
	const shown = (await thumbnail(page, 'hidden-photo').locator('img').getAttribute('src')) ?? '';
	expect((await visitor.get(shown)).status()).toBe(200);
	expect((await request.get(src)).status()).toBe(404);

	await page.goto('/_/admin/pages?search=/hidden-files', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: '/hidden-files' }).click();
	await page.getByRole('button', { name: 'Add block' }).click();
	await page.getByRole('option', { name: 'Hero', exact: true }).click();
	await page.getByRole('button', { name: 'Choose image' }).click();
	await thumbnail(page, 'hidden-photo').click();
	await expect(picker).toBeHidden();
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await openMedia(page);
	await thumbnail(page, 'hidden-photo').click();
	await dialog.getByRole('combobox', { name: 'Access' }).click();
	await page.getByRole('option', { name: 'Private' }).click();
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog.getByRole('alert')).toContainText('while /hidden-files has it');
	await visitor.dispose();
});

test('asks visitors to log in for a file', async ({ page, browser }) => {
	test.setTimeout(60_000);
	await openMedia(page);
	const dialog = page.getByRole('dialog');
	await page.getByRole('button', { name: 'Upload files' }).click();
	await dialog.getByRole('combobox', { name: 'Access' }).click();
	await page.getByRole('option', { name: 'Logged in' }).click();
	await page
		.getByLabel(/Drop files here/)
		.setInputFiles([{ name: 'members.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') }]);
	await expect(thumbnail(page, 'members.txt')).toContainText('Logged in');

	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'New page' }).click();
	await page.getByLabel('Title').fill('Members');
	await page.getByLabel('Path').fill('/file-to-log-in');
	await page.getByRole('button', { name: 'Create page' }).click();
	await page.getByRole('button', { name: 'Add block' }).click();
	await page.getByRole('option', { name: 'Call to action', exact: true }).click();
	const cta = page.getByRole('region', { name: 'Call to action', exact: true });
	await cta.getByLabel('Title').fill('For members');
	await cta.getByRole('button', { name: 'Choose file' }).click();
	await thumbnail(page, 'members.txt').click();
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByText('Draft saved')).toBeVisible();
	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	await page.getByRole('button', { name: 'Publish page' }).click();
	await expect(page.getByText('Published', { exact: true })).toBeVisible();

	// Logged out, and back on the same page after logging in.
	const empty = { cookies: [], origins: [] };
	const site = await (await browser.newContext({ storageState: empty })).newPage();
	await site.goto('/file-to-log-in', { waitUntil: 'networkidle' });
	const link = site.getByRole('main').getByRole('link', { name: 'members.txt' });
	const url = (await link.getAttribute('href')) ?? '';
	await link.click();
	await expect(site).toHaveURL('/login?next=%2Ffile-to-log-in');
	const logIn = async () => {
		await site.getByLabel('Email').fill(admin.email);
		await site.getByLabel('Password').fill(admin.password);
		await site.getByRole('main').getByRole('button', { name: 'Log in' }).click();
	};
	await site.waitForLoadState('networkidle');
	await logIn();
	await expect(site).toHaveURL('/file-to-log-in');
	const [download] = await Promise.all([site.waitForEvent('download'), link.click()]);
	expect(download.suggestedFilename()).toBe('members.txt');
	await expect(site).toHaveURL('/file-to-log-in');

	// Without a page that it was opened from, such as from an email, they get the file.
	await site.context().clearCookies();
	await site.goto(url, { waitUntil: 'networkidle' });
	await expect(site).toHaveURL(`/login?next=${encodeURIComponent(url)}`);
	const [direct] = await Promise.all([site.waitForEvent('download'), logIn()]);
	expect(direct.suggestedFilename()).toBe('members.txt');
	await site.context().close();
});

test('keeps uploading after the dialog is closed', async ({ page }) => {
	await openMedia(page);
	// Held back, so that the dialog is closed first.
	let release = () => {};
	const released = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/*', async (route) => {
		if (route.request().method() === 'POST') await released;
		await route.continue();
	});

	const names = ['background-1', 'background-2', 'background-3'];
	const buffer = await photo(200, 200);
	await upload(
		page,
		names.map((name) => ({ name: `${name}.jpg`, mimeType: 'image/jpeg', buffer }))
	);
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toBeHidden();
	await expect(page.getByRole('button', { name: 'Uploading 3' })).toBeVisible();

	release();
	for (const name of names) await expect(thumbnail(page, name)).toBeVisible();
	await expect(page.getByText('Upload finished')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Upload files' })).toBeVisible();
});

test('the header is as tall without buttons', async ({ page }) => {
	const heights = [];
	for (const path of ['', '/pages', '/layouts', '/media', '/redirects']) {
		await page.goto(`/_/admin${path}`, { waitUntil: 'networkidle' });
		heights.push((await page.locator('header').boundingBox())?.height);
	}
	expect(new Set(heights).size).toBe(1);
});

test('shows a whole image in the library, the picker and its dialog', async ({ page, context }) => {
	await openMedia(page);
	await upload(page, [
		{ name: 'preview-wide.jpg', mimeType: 'image/jpeg', buffer: await photo(1800, 600) },
		{ name: 'preview-text.txt', mimeType: 'text/plain', buffer: Buffer.from('text') }
	]);
	await expect(page.getByText('Upload finished')).toBeVisible();
	const button = page.getByRole('button', { name: 'Preview preview-wide' });
	const preview = page.getByRole('dialog', { name: 'preview-wide' });
	await expect(thumbnail(page, 'preview-text.txt')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Preview preview-text.txt' })).toBeHidden();

	// Few files leave the panel as high as many do. Without other pages below it, it goes down to the
	// edge of the window, and it always goes from the sidebar to the other side.
	const panel = page.getByRole('list', { name: 'Library' }).locator('..');
	await page.getByRole('searchbox').fill('preview-');
	await expect(page.getByRole('list', { name: 'Library' }).getByRole('listitem')).toHaveCount(2);
	const box = await panel.boundingBox();
	const main = await page.locator('header').boundingBox();
	if (!box || !main) throw new Error('The files are not visible');
	expect(box.height).toBeGreaterThan(384);
	expect(box.y + box.height).toBeCloseTo(await page.evaluate(() => innerHeight), 0);
	expect([box.x, box.width]).toEqual([main.x, main.width]);
	expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0);

	await button.click();
	const image = preview.getByRole('img', { name: 'preview-wide' });
	await expect(image).toBeInViewport({ ratio: 1 });
	expect((await image.boundingBox())?.width).toBeGreaterThan(1000);
	const [tab] = await Promise.all([
		context.waitForEvent('page'),
		preview.getByRole('link', { name: 'Open in new tab' }).click()
	]);
	await expect(tab).toHaveURL(/\/_\/media\/public\/[\da-f-]+\/1800\.webp$/);
	await tab.close();
	await page.keyboard.press('Escape');
	await expect(preview).toBeHidden();

	// Only the preview closes, not the dialog below it.
	await thumbnail(page, 'preview-wide').click();
	const dialog = page.getByRole('dialog', { name: 'Image', exact: true });
	await dialog.getByRole('button', { name: 'Preview preview-wide' }).click();
	await expect(preview).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(preview).toBeHidden();
	await expect(dialog).toBeVisible();
	await page.keyboard.press('Escape');

	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'New page' }).click();
	await page.getByLabel('Title').fill('Preview');
	await page.getByLabel('Path').fill('/image-preview');
	await page.getByRole('button', { name: 'Create page' }).click();
	await page.getByRole('button', { name: 'Add block' }).click();
	await page.getByRole('option', { name: 'Hero', exact: true }).click();
	await page.getByRole('button', { name: 'Choose image' }).click();
	const picker = page.getByRole('dialog', { name: 'Choose an image' });
	await picker.getByRole('searchbox').fill('preview-wide');
	await button.click();
	await expect(preview).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(preview).toBeHidden();
	await expect(picker).toBeVisible();
});

test('changes the access of several files, and deletes them', async ({ page }) => {
	const question = page.getByRole('alertdialog');
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	const select = (name: string) =>
		page.getByRole('checkbox', { name: `Select ${name}`, exact: true });
	const files = page.getByRole('list', { name: 'Library' }).getByRole('listitem');
	const file = (name: string) => files.filter({ has: select(name) });

	await openMedia(page);
	await upload(page, [
		{ name: 'several-photo.jpg', mimeType: 'image/jpeg', buffer: await photo(60, 40) },
		{ name: 'several-a.txt', mimeType: 'text/plain', buffer: Buffer.from('a') },
		{ name: 'several-b.txt', mimeType: 'text/plain', buffer: Buffer.from('b') }
	]);
	await expect(page.getByText('Upload finished')).toBeVisible();
	await page.getByRole('searchbox').fill('several-');
	await expect(files).toHaveCount(3);

	await select('several-a.txt').click();
	await expect(page.getByRole('dialog')).toBeHidden();
	await expect(page.getByText('1 selected')).toBeVisible();
	await expect(button('Upload files')).toBeHidden();
	await expect(select('all on this page')).toHaveAttribute('aria-checked', 'mixed');

	// Files that are no longer on the screen must not be changed.
	await page.getByRole('searchbox').fill('several');
	await expect(button('Upload files')).toBeVisible();
	await expect(select('several-a.txt')).not.toBeChecked();

	// An image can't have this level, which doesn't keep the others from it.
	await select('all on this page').click();
	await button('Change access').click();
	await question.getByRole('combobox', { name: 'Access' }).click();
	await page.getByRole('option', { name: 'Logged in' }).click();
	await question.getByRole('button', { name: 'Change access of 3 files' }).click();
	await expect(question).toContainText("1 file wasn't changed");
	await expect(question.getByRole('listitem')).toContainText('several-photo');
	await button('Close').click();
	await expect(question).toBeHidden();
	await expect(select('several-photo')).toBeChecked();
	await expect(file('several-a.txt')).toContainText('Logged in');
	await expect(file('several-b.txt')).toContainText('Logged in');

	await select('several-a.txt').click();
	await button('Delete').click();
	await expect(question).toContainText("They aren't used anywhere");
	await question.getByRole('button', { name: 'Delete 2 files' }).click();
	await expect(question).toBeHidden();
	await expect(files).toHaveCount(1);
	await expect(file('several-b.txt')).toBeVisible();
	await expect(button('Upload files')).toBeVisible();
});
