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
import type { MediaStorage } from '../media/storage.js';
import { createAppFileService } from './app-files.js';
import { createItemService } from './items.js';
import { createMediaService } from './media.js';

const messages = defineCollection({
	name: 'messages',
	label: 'Messages',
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
	files = createAppFileService(db, media);
	items = createItemService(db, config, media);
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
async function open(id: string, who?: { id: string; role: 'visitor' | 'editor' }) {
	const url = (await files.get(id))?.url ?? '';
	return serveMedia({ method: 'GET', url: new URL(url, 'https://site.test') }, media, () =>
		Promise.resolve(who)
	);
}

describe('a private file', () => {
	it('is only sent to its owner and to editors', async () => {
		const id = await files.upload(pdf(), { owner: 'grace' });

		expect((await open(id)).status).toBe(404);
		expect((await open(id, { id: 'joan', role: 'visitor' })).status).toBe(404);
		for (const who of [
			{ id: 'grace', role: 'visitor' as const },
			{ id: 'ada', role: 'editor' as const }
		]) {
			const response = await open(id, who);
			expect(response.status).toBe(200);
			expect(response.headers.get('cache-control')).toBe('private, no-store');
			expect(response.headers.get('content-disposition')).toContain('attachment');
			expect(await response.text()).toBe('secret');
		}
	});

	it('is not sent to visitors if nobody owns it', async () => {
		const id = await files.upload(pdf());
		expect((await open(id, { id: 'grace', role: 'visitor' })).status).toBe(404);
		expect((await open(id, { id: 'ada', role: 'editor' })).status).toBe(200);
	});

	it('is kept as it is, even if it is an image, also when it is replaced', async () => {
		const id = await files.upload(png());
		expect(await files.get(id)).toMatchObject({ private: true, type: 'image/png', name: 'Me.PNG' });
		expect((await files.get(id))?.image).toBeUndefined();

		await media.replace(id, png());
		expect((await files.get(id))?.image).toBeUndefined();
		expect((await open(id)).status).toBe(404);
	});

	it('is left out where editors choose one for a page', async () => {
		const id = await files.upload(pdf('chosen.pdf'));
		const query = { search: 'chosen', imagesOnly: false, page: 1, order: 'newest' } as const;
		const find = async (options: { publicOnly?: boolean; access?: 'public' | 'private' }) =>
			(await media.list({ ...query, publicOnly: false, ...options })).items.map(({ id }) => id);
		expect(await find({})).toEqual([id]);
		expect(await find({ access: 'private' })).toEqual([id]);
		expect(await find({ access: 'public' })).toEqual([]);
		expect(await find({ publicOnly: true })).toEqual([]);
	});

	it('goes with the last item that has it', async () => {
		const id = await files.upload(pdf());
		const shown = await files.upload(pdf(), { public: true });
		const first = await items.putDraft('messages', 'first', { name: 'A', attachment: id });
		const second = await items.putDraft('messages', 'second', { name: 'B', attachment: id });
		const third = await items.putDraft('messages', 'third', { name: 'C', attachment: shown });

		await items.delete(first);
		expect(await files.get(id)).toBeDefined();
		await items.delete(second);
		expect(await files.get(id)).toBeUndefined();
		// Editors look after public files in the media library.
		await items.delete(third);
		expect(await files.get(shown)).toBeDefined();
	});
});

it('converts public images, and sends other public files to everyone', async () => {
	const image = await files.upload(png(), { public: true });
	expect((await files.get(image))?.image?.src).toMatch(/^https:\/\/cdn\.test\/.+\.webp$/);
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
