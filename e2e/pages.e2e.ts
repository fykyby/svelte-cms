import { expect, test, type Page } from '@playwright/test';
import { adminSession } from './login.js';
import { skipRedirect } from './redirect.js';

const row = (page: Page, path: string) =>
	page.getByRole('row').filter({ has: page.getByRole('link', { name: path, exact: true }) });

async function openAdmin(page: Page) {
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
}

async function createPage(page: Page, title: string, path: string) {
	await page.getByRole('button', { name: 'New page' }).click();
	await page.getByLabel('Title').fill(title);
	await page.getByLabel('Path').fill(path);
	await page.getByRole('button', { name: 'Create page' }).click();
}

async function choose(
	page: Page,
	path: string,
	item: 'Duplicate' | 'Settings' | 'Publish' | 'Unpublish' | 'Delete'
) {
	await page.getByRole('button', { name: `Actions for ${path}`, exact: true }).click();
	await page.getByRole('menuitem', { name: item, exact: true }).click();
	if (item === 'Publish') await page.getByRole('button', { name: 'Publish page' }).click();
}

test('lists pages with their status', async ({ page }) => {
	await openAdmin(page);

	await expect(row(page, '/about')).toContainText('Published');
	await expect(row(page, '/draft')).toContainText('Draft');
});

test('filters pages, and the editor leads back to them', async ({ page }) => {
	const filter = (name: string) =>
		page.getByRole('main').getByRole('button', { name, exact: true }).first();
	const pick = async (label: string, option: string) => {
		await filter(label).click();
		await page.getByRole('menuitemradio', { name: option, exact: true }).click();
	};
	await page.goto('/_/admin/pages?search=%2Fabout', { waitUntil: 'networkidle' });
	const about = page.getByRole('link', { name: '/about', exact: true });
	await expect(about).toBeVisible();

	await pick('Status', 'Published');
	await expect(filter('Status: Published')).toBeVisible();
	await pick('Block', 'Hero');
	await expect(page).toHaveURL('/_/admin/pages?search=%2Fabout&status=published&block=hero');
	await about.click();
	await page.getByRole('link', { name: 'Back to pages' }).click();
	await expect(page).toHaveURL('/_/admin/pages?search=%2Fabout&status=published&block=hero');

	await pick('Status: Published', 'Draft');
	await expect(page.getByText('No pages found')).toBeVisible();
	await filter('Clear filters').click();
	await expect(page).toHaveURL('/_/admin/pages?search=%2Fabout');
	await expect(about).toBeVisible();

	// One that isn't in the config has no effect.
	await page.goto('/_/admin/pages?search=%2Fabout&block=gone', { waitUntil: 'networkidle' });
	await expect(about).toBeVisible();
});

test('creates, publishes, changes and deletes a page', async ({ page, request }) => {
	const status = async (path: string) => (await request.get(path)).status();
	await openAdmin(page);

	await createPage(page, 'Contact', 'contact/');
	await expect(page.getByRole('heading', { name: '/contact' })).toBeVisible();
	await page.getByRole('link', { name: 'Back to pages' }).click();
	await expect(row(page, '/contact')).toContainText('Draft');
	expect(await status('/contact')).toBe(404);

	await choose(page, '/contact', 'Publish');
	await expect(row(page, '/contact')).toContainText('Published');
	expect(await (await request.get('/contact')).text()).toContain(
		'<title>Contact - Svelte CMS</title>'
	);

	await choose(page, '/contact', 'Settings');
	await expect(page.getByLabel('Path')).toHaveValue('/contact');
	await page.getByLabel('Title').fill('Get in touch');
	// Near the top, as the pages of the other tests can fill the first page of the list.
	await page.getByLabel('Path').fill('/contact-us');
	await page.getByRole('button', { name: 'Save' }).click();
	await page.getByRole('button', { name: 'No redirect' }).click();
	await expect(row(page, '/contact-us')).toContainText('Unpublished changes');
	expect(await status('/contact')).toBe(404);
	expect(await (await request.get('/contact-us')).text()).toContain(
		'<title>Contact - Svelte CMS</title>'
	);

	await choose(page, '/contact-us', 'Publish');
	await expect(row(page, '/contact-us')).toContainText('Published');
	expect(await (await request.get('/contact-us')).text()).toContain(
		'<title>Get in touch - Svelte CMS</title>'
	);

	await choose(page, '/contact-us', 'Unpublish');
	await page.getByRole('button', { name: 'Unpublish page' }).click();
	await skipRedirect(page);
	await expect(row(page, '/contact-us')).toContainText('Draft');
	expect(await status('/contact-us')).toBe(404);

	await choose(page, '/contact-us', 'Delete');
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect(row(page, '/contact-us')).toBeVisible();

	await choose(page, '/contact-us', 'Delete');
	await page.getByRole('button', { name: 'Delete page' }).click();
	await expect(row(page, '/contact-us')).toBeHidden();
	expect(await status('/contact-us')).toBe(404);
});

test('duplicates a page, from the list and from its editor', async ({ page, request }) => {
	const dialog = page.getByRole('dialog');
	await page.goto('/_/admin/pages?search=%2Fabout', { waitUntil: 'networkidle' });
	await choose(page, '/about', 'Duplicate');
	await expect(dialog.getByLabel('Path')).toHaveValue('/about-copy');
	await dialog.getByLabel('Path').fill('/about');
	await dialog.getByRole('button', { name: 'Duplicate page' }).click();
	await expect(dialog).toContainText('There is already a page at "/about"');
	await dialog.getByLabel('Path').fill('/copied-once');
	// Another test looks for the only page with the title "About".
	await dialog.getByLabel('Title').fill('Copied');
	await dialog.getByRole('button', { name: 'Duplicate page' }).click();

	await expect(page.getByRole('heading', { name: 'Page: /copied-once' })).toBeVisible();
	await expect(page.getByRole('status').filter({ hasText: 'Draft' })).toBeVisible();
	const blocks = page.getByRole('navigation', { name: 'Blocks' }).getByRole('listitem');
	const count = await blocks.count();
	expect(count).toBeGreaterThan(0);
	expect((await request.get('/copied-once')).status()).toBe(404);

	await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
	await dialog.getByLabel('Path').fill('/copied-twice');
	await dialog.getByRole('button', { name: 'Duplicate page' }).click();
	await expect(page.getByRole('heading', { name: 'Page: /copied-twice' })).toBeVisible();
	await expect(blocks).toHaveCount(count);

	// A collection can't have a second page.
	await page.goto('/_/admin/pages?search=%2Fposts', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Actions for /posts/[slug]', exact: true }).click();
	await expect(page.getByRole('menuitem', { name: 'Settings' })).toBeVisible();
	await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toBeHidden();
});

test('explains what is wrong with a path', async ({ page }) => {
	await openAdmin(page);
	await createPage(page, 'Copy', '/about');
	await expect(page.getByText('There is already a page at "/about"')).toBeVisible();

	for (const [path, message] of [
		['/_/admin/x', 'reserved'],
		['/a?b=1', 'Use only letters'],
		['', 'Enter a path']
	] as const) {
		await page.getByLabel('Path').fill(path);
		await page.getByRole('button', { name: 'Create page' }).click();
		await expect(page.getByText(message)).toBeVisible();
	}

	// Opening it again starts over.
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'New page' }).click();
	await expect(page.getByLabel('Title')).toHaveValue('');
	await expect(page.getByText('Enter a path')).toBeHidden();

	await page.keyboard.press('Escape');
	await choose(page, '/draft', 'Settings');
	await page.getByLabel('Path').fill('/about');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('There is already a page at "/about"')).toBeVisible();
});

test('refuses every change once the session is gone', async ({ page, context }) => {
	const session = await context.cookies();
	const preview = page.getByRole('region', { name: 'Search result preview' });
	const actions = {
		create: async () => {
			// The dialogs themselves already need the session, for how the page looks in search results.
			await context.addCookies(session);
			await page.getByRole('button', { name: 'New page' }).click();
			await page.getByLabel('Title').fill('Intruder');
			await page.getByLabel('Path').fill('/intruder');
			await expect(preview).toContainText('Intruder - ');
			await context.clearCookies();
			await page.getByRole('button', { name: 'Create page' }).click();
		},
		edit: async () => {
			await context.addCookies(session);
			await choose(page, '/draft', 'Settings');
			await page.getByLabel('Title').fill('Intruder');
			await expect(preview).toContainText('Intruder - ');
			await context.clearCookies();
			await page.getByRole('button', { name: 'Save' }).click();
		},
		unpublish: async () => {
			await choose(page, '/about', 'Unpublish');
			await page.getByRole('button', { name: 'Unpublish page' }).click();
		},
		publish: () => choose(page, '/draft', 'Publish'),
		delete: async () => {
			// The dialog itself already needs the session, to say where the page is used.
			await context.addCookies(session);
			await choose(page, '/draft', 'Delete');
			await expect(page.getByRole('button', { name: 'Delete page' })).toBeVisible();
			await context.clearCookies();
			await page.getByRole('button', { name: 'Delete page' }).click();
		}
	};

	for (const [name, action] of Object.entries(actions)) {
		await test.step(name, async () => {
			await openAdmin(page);
			await context.clearCookies();
			await action();
			await expect(page).toHaveURL('/_/admin/login');
			await expect(
				page.getByText(/^(Page|Settings) (created|saved|deleted)$|is (no longer )?live/)
			).toBeHidden();
			await context.addCookies(session);
		});
	}

	await openAdmin(page);
	await expect(row(page, '/draft')).toContainText('Draft');
	await expect(row(page, '/about')).toContainText('Published');
	await expect(row(page, '/intruder')).toBeHidden();
});

test.describe('with animations', () => {
	test.use({ contextOptions: { reducedMotion: 'no-preference' } });

	test('dialogs fade out when they close', async ({ page }) => {
		await openAdmin(page);
		const closing = () =>
			page.evaluate(
				() =>
					new Promise<string[]>((resolve) => {
						const seen = new Set<string>();
						const start = performance.now();
						const look = () => {
							const dialog = document.querySelector('[role=dialog], [role=alertdialog]');
							if (dialog) seen.add(dialog.getAttribute('data-state') ?? '');
							if ((dialog || !seen.size) && performance.now() - start < 4000) {
								requestAnimationFrame(look);
							} else resolve([...seen]);
						};
						look();
					})
			);

		for (const open of [
			() => page.getByRole('button', { name: 'New page' }).click(),
			async () => {
				await page.getByRole('button', { name: 'Actions for /about', exact: true }).click();
				await page.getByRole('menuitem', { name: 'Delete' }).click();
			}
		]) {
			await open();
			await expect(page.getByRole('dialog').or(page.getByRole('alertdialog'))).toBeVisible();
			const states = closing();
			await page.keyboard.press('Escape');
			expect(await states).toContain('closed');
		}
	});
});

test('refuses to list pages for visitors', async ({ page, playwright, baseURL }) => {
	await openAdmin(page);
	const sent = page.waitForRequest((request) => request.url().includes('createPage'));
	await createPage(page, 'Copy', '/about');
	// The first page of the list, written the way SvelteKit sends arguments.
	const payload = Buffer.from('[{"search":1,"page":2},"",1]').toString('base64url');
	const url = (await sent).url().replace(/createPage.*/, `listPages?payload=${payload}`);

	const list = async (storageState?: string) => {
		const context = await playwright.request.newContext({ baseURL, storageState });
		return (await context.get(url)).text();
	};

	expect(await list(adminSession)).toContain('/about');

	const refused = await list();
	expect(refused).toContain('/_/admin/login');
	expect(refused).not.toContain('/about');
});
