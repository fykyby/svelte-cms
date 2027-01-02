import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Component } from 'svelte';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import { defineConfig, layout } from '../../core/config.js';
import { defineCollection, defineLayout } from '../../core/definitions.js';
import { file, text } from '../../core/fields.js';
import { user } from '../db/schema.js';
import { localFiles } from '../media/local-files.js';
import { serveMedia } from '../media/serve.js';
import { isSigned } from '../media/signed-links.js';
import type { MediaStorage } from '../media/storage.js';
import { createAppFileService } from './app-files.js';
import { createAppItemService } from './app-items.js';
import { createItemService } from './items.js';
import { createMediaService } from './media.js';
import { createUploadService } from './uploads.js';

const messages = defineCollection({
	name: 'messages',
	label: 'Messages',
	itemLabel: 'Message',
	private: true,
	fields: { name: text(), attachment: file() }
});
const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
const config = defineConfig({
	blocks: [],
	layouts: [layout(defineLayout({ name: 'main', label: 'Main', fields: {} }), component)],
	collections: [messages]
});

const PIXEL = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
	'base64'
);
const png = () => new File([PIXEL], 'Me.PNG', { type: 'image/png' });
const pdf = (name = 'Order.pdf') => new File(['secret'], name, { type: 'application/pdf' });

let directory: string;
let connection: Awaited<ReturnType<typeof connectUnitDatabase>>;
let media: ReturnType<typeof createMediaService>;
let files: ReturnType<typeof createAppFileService>;
let items: ReturnType<typeof createItemService>;
let appItems: ReturnType<typeof createAppItemService>;
let uploads: ReturnType<typeof createUploadService>;

beforeAll(async () => {
	directory = await mkdtemp(join(tmpdir(), 'svelte-cms-files-'));
	// Like a storage that visitors can load files from directly.
	const storage: MediaStorage = {
		...localFiles(directory),
		publicUrl: (key) => `https://cdn.test/${key}`
	};
	connection = await connectUnitDatabase('app_files');
	const { db } = connection;
	media = createMediaService(db, config, storage, 1000);
	files = createAppFileService(db, media, 'secret');
	items = createItemService(db, config, media);
	appItems = createAppItemService(db, config, media, items);
	uploads = createUploadService(db, config, media);
	await db.insert(user).values([
		{ id: 'grace', name: 'Grace', email: 'grace@example.test', role: 'visitor' },
		{ id: 'joan', name: 'Joan', email: 'joan@example.test', role: 'visitor' }
	]);
}, 30_000);
afterAll(async () => {
	await connection?.close();
	await rm(directory, { recursive: true, force: true });
});

/** Opens a file's link as someone. */
async function open(id: string, who?: { id: string; role: string; permissions?: string[] }) {
	const url = (await media.get(id))?.url ?? '';
	return serveMedia({ method: 'GET', url: new URL(url, 'https://site.test') }, media, {
		findUser: () => Promise.resolve(who)
	});
}

describe('a private file', () => {
	it('is only sent to its owner, and to those whose role can see uploads', async () => {
		const id = await files.upload(pdf(), { owner: 'grace' });

		expect((await open(id)).status).toBe(404);
		expect((await open(id, { id: 'joan', role: 'visitor' })).status).toBe(404);
		for (const who of [
			{ id: 'grace', role: 'visitor' },
			{ id: 'ada', role: 'admin' },
			{ id: 'linus', role: 'editor', permissions: ['uploads.view'] }
		]) {
			const response = await open(id, who);
			expect(response.status).toBe(200);
			expect(response.headers.get('cache-control')).toBe('private, no-store');
			expect(response.headers.get('content-disposition')).toContain('attachment');
			expect(await response.text()).toBe('secret');
		}
	});

	it('can be downloaded with a link that the app made, until it expires', async () => {
		const attachment = await media.upload(pdf('Invoice.pdf'), 'private');
		const id = await items.putDraft('messages', 'invoice', { name: 'Grace', attachment });
		const invoice = await appItems.get(messages, id);
		if (!invoice?.attachment) throw new Error('The file is missing');

		const follow = (link: string) => {
			const url = new URL(link, 'https://site.test');
			const isAllowed = isSigned('secret', url);
			return serveMedia({ method: 'GET', url }, media, {
				findUser: () => Promise.resolve(undefined),
				isSigned: isAllowed
			});
		};
		expect((await follow(invoice.attachment.url)).status).toBe(404);
		const response = await follow(await files.getLink(invoice.attachment));
		expect(await response.text()).toBe('secret');
		expect(response.headers.get('cache-control')).toBe('private, no-store');

		// It is only for this file.
		const other = await files.get(await files.upload(pdf()));
		const { search } = new URL(await files.getLink(invoice.attachment), 'https://site.test');
		expect((await follow((other?.url ?? '') + search)).status).toBe(404);
	});

	it('is not sent to visitors if nobody owns it', async () => {
		const id = await files.upload(pdf());
		expect((await open(id, { id: 'grace', role: 'visitor' })).status).toBe(404);
		expect((await open(id, { id: 'ada', role: 'admin' })).status).toBe(200);
	});

	it('needs a role that can see uploads, or a private item that has the file', async () => {
		const id = await files.upload(pdf('Application.pdf'), { owner: 'grace' });
		const openWith = async (...permissions: string[]) =>
			(await open(id, { id: 'linus', role: 'editor', permissions })).status;

		expect(await openWith('media.edit', 'uploads.delete')).toBe(404);
		// Nothing has the file yet.
		expect(await openWith('collections/messages.view')).toBe(404);
		await items.putDraft('messages', 'application', { name: 'Grace', attachment: id });
		expect(await openWith('collections/messages.view')).toBe(200);
		expect(await openWith('collections/*.view')).toBe(200);
		expect(await openWith('collections/messages.delete')).toBe(404);
	});

	it('of the library needs a permission of its own', async () => {
		const id = await media.upload(pdf('Contract.pdf'), 'private');
		await items.putDraft('messages', 'contract', { name: 'Grace', attachment: id });
		const openWith = async (...permissions: string[]) =>
			(await open(id, { id: 'linus', role: 'editor', permissions })).status;

		expect(await openWith('private-media.view')).toBe(200);
		expect(await openWith('media.edit', 'uploads.view', 'collections/*.view')).toBe(404);
		expect((await open(id, { id: 'joan', role: 'visitor' })).status).toBe(404);

		const uploaded = await files.upload(pdf());
		const shown = await media.upload(pdf());
		expect(await media.hasPrivate([shown, id])).toBe(true);
		expect(await media.hasPrivate([shown, uploaded])).toBe(false);
	});
});

describe('an upload', () => {
	it('is kept as it is, even if it is a public image', async () => {
		for (const options of [{}, { public: true }]) {
			const id = await files.upload(png(), options);
			expect(await files.get(id)).toMatchObject({
				private: !options.public,
				type: 'image/png',
				name: 'Me.PNG'
			});
			expect((await files.get(id))?.image).toBeUndefined();
		}
	});

	it('is not part of the media library', async () => {
		const id = await files.upload(pdf('apart.pdf'), { public: true });
		const own = await media.upload(pdf('apart too.pdf'));
		const { items: found } = await media.list({
			search: 'apart',
			imagesOnly: false,
			usableOnly: false,
			page: 1,
			order: 'newest'
		});
		expect(found.map(({ id }) => id)).toEqual([own]);

		// Editors can't change it there, and the app's code can't reach the files of the library.
		await media.setAlt(id, 'Changed', false);
		await media.delete(id);
		expect(await files.get(id)).toMatchObject({ name: 'apart.pdf' });
		expect(await files.get(own)).toBeUndefined();
		expect(await files.delete(own)).toBe(false);
		await uploads.delete(own);
		expect((await media.getFiles([own])).size).toBe(1);
	});

	it('goes with the last item that has it, unlike a file of the library', async () => {
		const id = await files.upload(pdf(), { public: true });
		const shown = await media.upload(pdf());
		const first = await items.putDraft('messages', 'first', { name: 'A', attachment: id });
		const second = await items.putDraft('messages', 'second', { name: 'B', attachment: id });
		const third = await items.putDraft('messages', 'third', { name: 'C', attachment: shown });

		await items.delete(first);
		expect(await files.get(id)).toBeDefined();
		await items.delete(second);
		expect(await files.get(id)).toBeUndefined();
		await items.delete(third);
		expect((await media.getFiles([shown])).size).toBe(1);
	});

	it('is listed with who sent it and what has it, and stays while something does', async () => {
		const id = await files.upload(pdf('listed.pdf'), { owner: 'joan' });
		const unused = await files.upload(pdf('listed too.pdf'), { public: true });
		const holder = await items.putDraft('messages', 'holder', { name: 'Joan', attachment: id });
		const list = async (search: string, usage?: 'used' | 'unused') =>
			(await uploads.list({ search, page: 1, usage }, () => true)).items;

		expect(await list('listed', 'used')).toEqual([
			expect.objectContaining({
				id,
				name: 'listed.pdf',
				size: 6,
				isPublic: false,
				owner: { name: 'Joan', email: 'joan@example.test' },
				items: [{ id: holder, collection: 'messages', title: 'Joan' }]
			})
		]);
		expect(await list('listed', 'unused')).toEqual([
			expect.objectContaining({ id: unused, isPublic: true, owner: null, items: [] })
		]);
		expect((await list('joan@example')).map(({ id }) => id)).toEqual([id]);
		// The list doesn't tell what is in a collection that someone can't see.
		const hidden = await uploads.list({ search: 'listed.pdf', page: 1 }, () => false);
		expect(hidden.items[0]?.items.map(({ title }) => title)).not.toContain('Joan');

		await expect(uploads.delete(id)).rejects.toThrow('It belongs to the Message “Joan”');
		expect(await files.get(id)).toBeDefined();
		await uploads.delete(unused);
		expect(await files.get(unused)).toBeUndefined();
	});
});

it('sends public files to everyone', async () => {
	const id = await files.upload(pdf(), { public: true });
	expect((await open(id)).headers.get('location')).toMatch(/^https:\/\/cdn\.test\//);
});

it('refuses files that are too large, empty or of another type', async () => {
	const large = new File(['x'.repeat(1001)], 'a.pdf');
	await expect(files.upload(large)).rejects.toThrow('Use a file of up to 1 KB');
	await expect(files.upload(large, { maxSize: 5000 })).rejects.toThrow('Use a file of up to');
	await expect(files.upload(pdf(), { maxSize: 3 })).rejects.toThrow('Use a file of up to');
	await expect(files.upload(new File([], 'a.pdf'))).rejects.toThrow('This file is empty');
	const accept = ['pdf', 'jpg'];
	for (const name of ['a.exe', 'pdf', 'a.pdf.html']) {
		await expect(files.upload(pdf(name), { accept })).rejects.toThrow('pdf, jpg');
	}
	expect(await files.upload(pdf('A.PDF'), { accept })).toBeTruthy();
});

it('finds and deletes only the files of an owner', async () => {
	const id = await files.upload(pdf(), { owner: 'grace' });
	expect(await files.get(id, { owner: 'joan' })).toBeUndefined();
	expect(await files.delete(id, { owner: 'joan' })).toBe(false);
	// Such as when nobody is logged in.
	await expect(files.delete(id, { owner: undefined })).rejects.toThrow('`owner` has to be');
	expect(await files.get(id, { owner: 'grace' })).toMatchObject({ owner: 'grace' });
	expect(await files.delete(id, { owner: 'grace' })).toBe(true);
	expect(await files.get(id)).toBeUndefined();
	expect(await files.get('nothing')).toBeUndefined();
});
