import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { testDatabaseUrl } from './database.js';
import { adminSession } from './login.js';
import { openMailbox, type Mailbox } from './mailbox.js';

const sql = postgres(testDatabaseUrl, { max: 1 });
let mailbox: Mailbox;

test.beforeAll(async () => {
	await sql`delete from cms.items where collection = 'messages'`;
	mailbox = await openMailbox();
});
test.afterAll(async () => {
	await mailbox.close();
	await sql.end();
});

test('visitors send a message, which only the admin panel shows', async ({ page, browser }) => {
	await page.goto('/get-in-touch', { waitUntil: 'networkidle' });
	await page.getByLabel('Name').fill('Grace');
	await page.getByRole('button', { name: 'Send message' }).click();
	await expect(page.getByText('Enter your email address')).toBeVisible();
	await expect(page.getByLabel('Name')).toHaveValue('Grace');

	await page.getByLabel('Email').fill('grace@example.test');
	await page.getByLabel('Message').fill('<b>Hello</b> there');
	const attach = (name: string) =>
		page.getByLabel('Attachment').setInputFiles({
			name,
			mimeType: 'application/pdf',
			buffer: Buffer.from('What I want')
		});
	await attach('order.exe');
	await page.getByRole('button', { name: 'Send message' }).click();
	await expect(page.getByText('Use one of these files: pdf, jpg, jpeg, png')).toBeVisible();
	await attach('order.pdf');
	await page.getByRole('button', { name: 'Send message' }).click();
	await expect(page.getByText('Thank you.')).toBeVisible();

	await expect.poll(() => mailbox.emails.length).toBe(1);
	const [email = ''] = mailbox.emails;
	expect(email).toContain('To: office@example.test');
	expect(email).toContain('Reply-To: grace@example.test');
	expect(email).toContain('&lt;b&gt;Hello&lt;/b&gt; there');

	const context = await browser.newContext({ storageState: adminSession });
	const admin = await context.newPage();
	await admin.goto('/_/admin/collections/messages', { waitUntil: 'networkidle' });
	const row = admin.getByRole('row').filter({ hasText: 'Grace' });
	await expect(row).toContainText('grace@example.test');
	await expect(admin.getByRole('columnheader', { name: 'Created' })).toHaveCount(1);
	await expect(admin.getByRole('button', { name: 'New message' })).toBeHidden();
	await row.getByRole('link', { name: 'Grace' }).click();

	// Editors can read what someone sent, but not change it.
	const message = admin.getByRole('region', { name: 'Message' });
	await expect(message).toContainText('Created');
	await expect(message.getByLabel('Name')).toHaveValue('Grace');
	await expect(message.getByLabel('Message')).toHaveValue('<b>Hello</b> there');
	for (const input of await message.getByRole('textbox').all()) {
		await expect(input).not.toBeEditable();
	}
	for (const name of ['Save', 'Duplicate', 'Publish', 'Preview', 'Edit', 'Remove']) {
		await expect(admin.getByRole('button', { name, exact: true })).toBeHidden();
	}

	// Nobody else can download the attachment.
	const link = await admin.getByRole('link', { name: 'Download' }).getAttribute('href');
	expect(link).toMatch(/order\.pdf$/);
	const file = await context.request.get(link ?? '');
	expect(await file.text()).toBe('What I want');
	expect(file.headers()['cache-control']).toBe('private, no-store');
	expect((await page.request.get(link ?? '')).status()).toBe(404);

	// It has a list of its own instead of being in the library, and can't be taken out of the message.
	await admin.goto('/_/admin/media', { waitUntil: 'networkidle' });
	const library = admin.getByRole('list', { name: 'Library' });
	await expect(library.or(admin.getByText('No files yet.'))).toBeVisible();
	await expect(admin.getByRole('button', { name: 'order.pdf', exact: true })).toBeHidden();
	await admin.getByRole('radio', { name: 'Uploads' }).click();
	await expect(admin).toHaveURL(/\/media\/uploads$/);
	await admin.getByLabel('Search uploads').fill('order');
	const upload = admin.getByRole('row').filter({ hasText: 'order.pdf' });
	await expect(upload.getByRole('link', { name: 'Grace', exact: true })).toBeVisible();
	await upload.getByRole('button', { name: 'Delete order.pdf' }).click();
	const confirm = admin.getByRole('alertdialog');
	await confirm.getByRole('button', { name: /^Delete/ }).click();
	await expect(confirm).toContainText('It belongs to the Message “Grace”');
	await confirm.getByRole('button', { name: 'Close' }).click();
	await expect(confirm).toBeHidden();
	await expect(upload).toBeVisible();

	// It goes with the message.
	await admin.goto('/_/admin/collections/messages', { waitUntil: 'networkidle' });
	await admin.getByRole('button', { name: /^Actions for/ }).click();
	await expect(admin.getByRole('menuitem', { name: 'Duplicate' })).toBeHidden();
	await admin.getByRole('menuitem', { name: 'Delete' }).click();
	await admin
		.getByRole('alertdialog')
		.getByRole('button', { name: /^Delete/ })
		.click();
	await expect(admin.getByText('Nothing here yet')).toBeVisible();
	expect((await context.request.get(link ?? '')).status()).toBe(404);
	await admin.goto('/_/admin/media/uploads?search=order.pdf', { waitUntil: 'networkidle' });
	await expect(admin.getByText('Nothing found')).toBeVisible();

	// A page can't show the items, and lists can't be filled with them.
	await admin.goto('/_/admin/pages', { waitUntil: 'networkidle' });
	await admin.getByRole('button', { name: 'New page' }).click();
	await admin.getByRole('dialog').getByLabel('Kind').click();
	await expect(admin.getByRole('option', { name: /Posts/ })).toBeVisible();
	await expect(admin.getByRole('option', { name: /Messages/ })).toBeHidden();
	await context.close();
});

test('refuses a file that is too large before sending it', async ({ page }) => {
	await page.goto('/get-in-touch', { waitUntil: 'networkidle' });
	await page.getByLabel('Name').fill('Ida');
	await page.getByLabel('Email').fill('ida@example.test');
	await page.getByLabel('Message').fill('Hello');
	// More than the server accepts, which would leave the browser waiting.
	await page.getByLabel('Attachment').setInputFiles({
		name: 'large.pdf',
		mimeType: 'application/pdf',
		buffer: Buffer.alloc(20 * 1024 * 1024)
	});
	const sent: string[] = [];
	page.on('request', (request) => {
		if (request.method() === 'POST') sent.push(request.url());
	});
	await page.getByRole('button', { name: 'Send message' }).click();
	await expect(page.getByText('Use a file of up to 5 MB')).toBeVisible();
	await expect(page.getByLabel('Name')).toHaveValue('Ida');
	expect(sent).toEqual([]);
});

test('works without JavaScript', async ({ browser }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	await page.goto('/get-in-touch');
	await page.getByLabel('Name').fill('Joan');
	await page.getByLabel('Email').fill('joan@example.test');
	await page.getByLabel('Message').fill('Hello');
	await page.getByRole('button', { name: 'Send message' }).click();
	await expect(page.getByText('Thank you.')).toBeVisible();
	await context.close();
});

test('refuses a script that sends the form again and again', async ({ page }) => {
	await page.goto('/get-in-touch', { waitUntil: 'networkidle' });
	await page.getByLabel('Name').fill('Eve');
	await page.getByLabel('Email').fill('eve@example.test');
	await page.getByLabel('Message').fill('Buy now');
	const send = page.getByRole('button', { name: 'Send message' });
	// The tests before this one sent three, one of them with a file that isn't allowed.
	for (let sent = 0; sent < 2; sent++) {
		await send.click();
		await expect(page.getByText('Thank you.')).toBeVisible();
		await page.reload({ waitUntil: 'networkidle' });
		await page.getByLabel('Name').fill('Eve');
		await page.getByLabel('Email').fill('eve@example.test');
		await page.getByLabel('Message').fill('Buy now');
	}
	await send.click();
	await expect(page.getByRole('alert')).toContainText('Too many attempts');
});
