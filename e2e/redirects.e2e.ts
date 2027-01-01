import { expect, test, type Page } from '@playwright/test';

const row = (page: Page, from: string) =>
	page
		.getByRole('row')
		.filter({ has: page.getByRole('button', { name: `Actions for ${from}`, exact: true }) });

async function openRedirects(page: Page) {
	await page.goto('/_/admin/redirects', { waitUntil: 'networkidle' });
}

async function fill(page: Page, from: string, to: string) {
	await page.getByLabel('From').fill(from);
	await page.getByLabel('To', { exact: true }).fill(to);
}

async function createRedirect(page: Page, from: string, to: string) {
	await page.getByRole('button', { name: 'New redirect' }).click();
	await fill(page, from, to);
	await page.getByRole('button', { name: 'Create redirect' }).click();
}

async function choose(page: Page, from: string, item: 'Edit' | 'Delete') {
	await row(page, from).getByRole('button').click();
	await page.getByRole('menuitem', { name: item }).click();
}

async function move(page: Page, to: string) {
	await page.getByRole('button', { name: 'Settings' }).click();
	await page.getByLabel('Path').fill(to);
	await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('heading', { name: to, level: 1 })).toBeAttached();
}

test('offers a redirect when a live page moves', async ({ page, request }) => {
	const open = async (path: string) => {
		const response = await request.get(path, { maxRedirects: 0 });
		return [response.status(), response.headers().location];
	};
	const question = page.getByRole('alertdialog', { name: 'Redirect the old path?' });

	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'New page' }).click();
	await page.getByLabel('Title').fill('Moving');
	await page.getByLabel('Path').fill('/move-0');
	await page.getByRole('button', { name: 'Create page' }).click();
	await expect(page.getByRole('heading', { name: '/move-0' })).toBeVisible();

	// Nobody knows the path of a draft.
	await move(page, '/move-a');
	await expect(page.getByRole('dialog')).toBeHidden();
	await expect(question).toBeHidden();

	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	await page.getByRole('button', { name: 'Publish page' }).click();
	await expect(page.getByText('Published', { exact: true })).toBeVisible();

	await move(page, '/move-b');
	await expect(question).toContainText('/move-a');
	await question.getByRole('button', { name: 'Create redirect' }).click();
	await expect(question).toBeHidden();
	expect(await open('/move-a')).toEqual([301, '/move-b']);
	expect((await request.get('/move-a', { maxRedirects: 0 })).headers()['cache-control']).toBe(
		'no-cache'
	);

	// Older redirects follow the page, without a detour.
	await move(page, '/move-c');
	await question.getByRole('button', { name: 'Create redirect' }).click();
	await expect(question).toBeHidden();
	expect(await open('/move-a')).toEqual([301, '/move-c']);
	expect(await open('/move-b')).toEqual([301, '/move-c']);

	// Moving back to a path that was redirected doesn't cause a loop.
	await move(page, '/move-a');
	await question.getByRole('button', { name: 'Create redirect' }).click();
	await expect(question).toBeHidden();
	expect(await open('/move-a')).toEqual([200, undefined]);
	expect(await open('/move-b')).toEqual([301, '/move-a']);
	expect(await open('/move-c')).toEqual([301, '/move-a']);

	await move(page, '/move-d');
	await question.getByRole('button', { name: 'No redirect' }).click();
	expect((await open('/move-a'))[0]).toBe(404);

	// A live page goes before a redirect.
	await move(page, '/move-b');
	await question.getByRole('button', { name: 'No redirect' }).click();
	expect((await open('/move-b'))[0]).toBe(200);
	await openRedirects(page);
	await expect(row(page, '/move-a')).toBeHidden();
	await expect(row(page, '/move-b')).toContainText('Not in use');
	await expect(row(page, '/move-c')).not.toContainText('Not in use');
});

test('creates, changes and deletes a redirect', async ({ page, request }) => {
	const open = async (path: string) => {
		const response = await request.get(path, { maxRedirects: 0 });
		return [response.status(), response.headers().location];
	};
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: 'Redirects' }).click();
	await expect(page.getByRole('heading', { name: 'Redirects', level: 1 })).toBeVisible();

	await createRedirect(page, 'manual-old/', '/about?from=old#team');
	await expect(row(page, '/manual-old')).toContainText('/about?from=old#team');
	expect(await open('/manual-old')).toEqual([301, '/about?from=old#team']);

	await choose(page, '/manual-old', 'Edit');
	await expect(page.getByLabel('From')).toHaveValue('/manual-old');
	await fill(page, '/manual-żółty', 'https://example.com/x');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(row(page, '/manual-żółty')).toContainText('https://example.com/x');
	expect((await open('/manual-old'))[0]).toBe(404);
	expect(await open('/manual-żółty')).toEqual([301, 'https://example.com/x']);

	await expect(row(page, '/manual-żółty')).toContainText('Permanent');
	await choose(page, '/manual-żółty', 'Edit');
	await expect(page.getByRole('radio', { name: 'Permanent' })).toBeChecked();
	await page.getByRole('radio', { name: 'Temporary' }).click();
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(row(page, '/manual-żółty')).toContainText('Temporary');
	expect(await open('/manual-żółty')).toEqual([302, 'https://example.com/x']);

	// The dialog opens with what was saved, and keeps it.
	await choose(page, '/manual-żółty', 'Edit');
	await expect(page.getByRole('radio', { name: 'Temporary' })).toBeChecked();
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('dialog')).toBeHidden();
	expect((await open('/manual-żółty'))[0]).toBe(302);

	await choose(page, '/manual-żółty', 'Delete');
	await page.getByRole('button', { name: 'Delete redirect' }).click();
	await expect(row(page, '/manual-żółty')).toBeHidden();
	expect((await open('/manual-żółty'))[0]).toBe(404);
});

test('uses the type of the redirect that applies', async ({ page, request }) => {
	const open = async (path: string) => {
		const response = await request.get(path, { maxRedirects: 0 });
		return [response.status(), response.headers().location];
	};
	const createTemporary = async (from: string, to: string) => {
		await page.getByRole('button', { name: 'New redirect' }).click();
		await fill(page, from, to);
		await page.getByRole('radio', { name: 'Temporary' }).click();
		await page.getByRole('button', { name: 'Create redirect' }).click();
		await expect(row(page, from)).toContainText('Temporary');
	};

	await openRedirects(page);
	await createTemporary('/typed/[slug]', '/typed-new/[slug]');
	await createRedirect(page, '/typed/own', '/about');
	await expect(row(page, '/typed/own')).toContainText('Permanent');

	expect(await open('/typed/other')).toEqual([302, '/typed-new/other']);
	expect(await open('/typed/own')).toEqual([301, '/about']);

	// Once a page moves away from a path, its new redirect takes the place of the temporary one.
	await createTemporary('/typed-page', '/about');
	await page.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'New page' }).click();
	await page.getByLabel('Title').fill('Typed');
	await page.getByLabel('Path').fill('/typed-page');
	await page.getByRole('button', { name: 'Create page' }).click();
	await expect(page.getByRole('heading', { name: '/typed-page' })).toBeVisible();
	expect(await open('/typed-page')).toEqual([302, '/about']);
	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	await page.getByRole('button', { name: 'Publish page' }).click();
	await expect(page.getByText('Published', { exact: true })).toBeVisible();
	await move(page, '/typed-moved');
	const question = page.getByRole('alertdialog', { name: 'Redirect the old path?' });
	await question.getByRole('button', { name: 'Create redirect' }).click();
	await expect(question).toBeHidden();
	expect(await open('/typed-page')).toEqual([301, '/typed-moved']);
});

test('explains what is wrong with a redirect', async ({ page }) => {
	await openRedirects(page);
	await createRedirect(page, '/wrong-a', '/wrong-b');
	await expect(row(page, '/wrong-a')).toBeVisible();

	await page.getByRole('button', { name: 'New redirect' }).click();
	for (const [from, to, message] of [
		['/about', '/', 'There is a live page at "/about"'],
		['/wrong-a', '/', 'There is already a redirect from "/wrong-a"'],
		['/wrong-b', '/wrong-a', 'this would never end'],
		['/wrong-c', '/wrong-c/', 'must lead to a different path'],
		['/_/admin', '/', 'reserved'],
		['/wrong-c', 'about', 'Enter a path like /about'],
		['/wrong-c', '//example.com', 'Enter a path like /about']
	] as const) {
		await fill(page, from, to);
		await page.getByRole('button', { name: 'Create redirect' }).click();
		await expect(page.getByRole('dialog').getByText(message)).toBeVisible();
	}
});

test('follows a redirect inside the app', async ({ page }) => {
	const errors: Error[] = [];
	page.on('pageerror', (error) => errors.push(error));

	await openRedirects(page);
	await createRedirect(page, '/inside-old', '/about');
	await expect(row(page, '/inside-old')).toBeVisible();
	await createRedirect(page, '/inside-older', '/inside-old');
	await expect(row(page, '/inside-older')).toBeVisible();

	await createRedirect(page, '/inside-out', 'https://example.com/out');
	await expect(row(page, '/inside-out')).toBeVisible();
	await page.route('https://example.com/out', (route) => route.fulfill({ body: 'Another site' }));

	const follow = async (path: string) => {
		await page.evaluate((href) => {
			const link = document.createElement('a');
			link.href = href;
			link.textContent = 'Old link';
			document.querySelector('main')?.prepend(link);
		}, path);
		await page.getByRole('link', { name: 'Old link' }).click();
	};

	await page.goto('/', { waitUntil: 'networkidle' });
	await page.evaluate(() => document.body.setAttribute('data-same-document', ''));
	await follow('/inside-older');
	await expect(page).toHaveURL('/about');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('About the showcase');
	await expect(page.locator('body')).toHaveAttribute('data-same-document');
	await page.goBack();
	await expect(page).toHaveURL('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pages built from blocks');
	expect(errors).toEqual([]);

	await page.goto('/', { waitUntil: 'networkidle' });
	await follow('/inside-out');
	await expect(page).toHaveURL('https://example.com/out');
});

test('refuses changes once the session is gone', async ({ page, context }) => {
	const session = await context.cookies();
	await openRedirects(page);
	await createRedirect(page, '/guarded', '/about');
	await expect(row(page, '/guarded')).toBeVisible();

	const actions = {
		create: () => createRedirect(page, '/intruder', '/about'),
		edit: async () => {
			await choose(page, '/guarded', 'Edit');
			await fill(page, '/guarded', '/intruder');
			await page.getByRole('button', { name: 'Save' }).click();
		},
		delete: async () => {
			await choose(page, '/guarded', 'Delete');
			await page.getByRole('button', { name: 'Delete redirect' }).click();
		}
	};

	for (const [name, action] of Object.entries(actions)) {
		await test.step(name, async () => {
			await openRedirects(page);
			await context.clearCookies();
			await action();
			await expect(page).toHaveURL('/_/admin/login');
			await context.addCookies(session);
		});
	}

	await openRedirects(page);
	await expect(row(page, '/guarded')).toContainText('/about');
	await expect(row(page, '/intruder')).toBeHidden();
});

test('redirects everything below a path, and old addresses with parameters', async ({
	page,
	request
}) => {
	const open = async (path: string) => {
		const response = await request.get(path, { maxRedirects: 0 });
		return [response.status(), response.headers().location];
	};
	await openRedirects(page);
	await createRedirect(page, '/wild/*', '/about/*');
	await expect(row(page, '/wild/*')).toContainText('/about/*');
	expect(await open('/wild/a/b')).toEqual([301, '/about/a/b']);
	expect((await open('/wild'))[0]).toBe(404);

	// The home page is live, and still opens without the parameter.
	await createRedirect(page, '/?p=123', '/about');
	await expect(row(page, '/?p=123')).toContainText('/about');
	expect(await open('/?utm=x&p=123')).toEqual([301, '/about']);
	expect((await open('/?p=1234'))[0]).toBe(200);

	await choose(page, '/?p=123', 'Edit');
	await page.getByRole('radio', { name: 'Gone' }).click();
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(row(page, '/?p=123')).toContainText('Gone');
	expect((await open('/?p=123'))[0]).toBe(410);
	expect((await open('/'))[0]).toBe(200);
});
