import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import type { Component } from 'svelte';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import { block, defineConfig, layout } from '../../core/config.js';
import { defineBlock, defineCollection, defineLayout } from '../../core/definitions.js';
import { file, image, text } from '../../core/fields.js';
import type { MediaAccess } from '../../core/media.js';
import { localFiles } from '../media/local-files.js';
import { serveMedia } from '../media/serve.js';
import type { MediaStorage } from '../media/storage.js';
import { createAppItemService } from './app-items.js';
import { createItemService } from './items.js';
import { createLayoutService } from './layouts.js';
import { createMediaService } from './media.js';
import { createPageService } from './pages.js';
import { createSharedBlockService } from './shared-blocks.js';
import { createSiteSettingsService } from './site-settings.js';

const posts = defineCollection({
	name: 'posts',
	label: 'Posts',
	itemLabel: 'Post',
	fields: { title: text(), attachment: file() }
});
const invoices = defineCollection({
	name: 'invoices',
	label: 'Invoices',
	itemLabel: 'Invoice',
	private: true,
	fields: { title: text(), attachment: file(), scan: image() }
});
const hero = defineBlock({
	name: 'hero',
	label: 'Hero',
	fields: { image: image(), download: file() },
	settings: { background: image() }
});
const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
const config = defineConfig({
	blocks: [block(hero, component)],
	layouts: [
		layout(defineLayout({ name: 'main', label: 'Main', fields: { logo: image() } }), component)
	],
	collections: [posts, invoices]
});

const pdf = (name = 'Prices.pdf') => new File(['secret'], name, { type: 'application/pdf' });
let pixels: Uint8Array<ArrayBuffer>;
const photo = () => new File([pixels], 'Photo.png', { type: 'image/png' });

let directory: string;
let connection: Awaited<ReturnType<typeof connectUnitDatabase>>;
let media: ReturnType<typeof createMediaService>;
let items: ReturnType<typeof createItemService>;
let appItems: ReturnType<typeof createAppItemService>;
let pages: ReturnType<typeof createPageService>;
let shared: ReturnType<typeof createSharedBlockService>;

beforeAll(async () => {
	directory = await mkdtemp(join(tmpdir(), 'svelte-cms-media-'));
	// Like a storage that visitors can load files from directly.
	const storage: MediaStorage = {
		...localFiles(directory),
		publicUrl: (key) => `https://cdn.test/${key}`
	};
	const created = sharp({
		create: { width: 400, height: 300, channels: 3, background: '#808080' }
	});
	pixels = new Uint8Array(await created.png().toBuffer());
	connection = await connectUnitDatabase('media');
	const { db } = connection;
	media = createMediaService(db, config, storage, 100_000);
	items = createItemService(db, config, media);
	appItems = createAppItemService(db, config, media, items);
	pages = createPageService(db, config, media);
	shared = createSharedBlockService(db, config);
}, 30_000);
afterAll(async () => {
	await connection?.close();
	await rm(directory, { recursive: true, force: true });
});

const editor = { id: 'ada', role: 'editor' as const, permissions: ['private-media.view'] };
const writer = { id: 'linus', role: 'writer' as const, permissions: ['media.edit'] };
const visitor = { id: 'grace', role: 'visitor' as const };

const open = (url = '', who?: typeof editor | typeof writer | typeof visitor, signInUrl?: string) =>
	serveMedia({ method: 'GET', url: new URL(url, 'https://site.test') }, media, {
		findUser: () => Promise.resolve(who),
		signInUrl
	});

async function find(id: string) {
	const item = await media.get(id);
	if (!item) throw new Error('The file is missing');
	return item;
}

const setAccess = async (id: string, access: MediaAccess) =>
	media.update(id, { name: (await find(id)).name, alt: '', access });

/** The path of a public address in the storage. */
const toKey = (url = '') => url.replace('https://cdn.test/', '');

describe('a private file of the library', () => {
	it('is only sent to those whose role allows it, through the app', async () => {
		const download = (await find(await media.upload(pdf(), 'private'))).url;
		const { image: picture, url } = await find(await media.upload(photo(), 'private'));
		expect(picture?.src).toMatch(/^\/_\/media\/private\/[\da-f-]+\/400\.webp$/);

		for (const address of [download, url, picture?.src]) {
			expect((await open(address)).status).toBe(404);
			expect((await open(address, visitor)).status).toBe(404);
			expect((await open(address, writer)).status).toBe(404);
			const response = await open(address, editor);
			expect(response.status).toBe(200);
			expect(response.headers.get('cache-control')).toBe('private, no-store');
			await response.body?.cancel();
		}
		// Nobody gets there with the address of a public one, or an image made from it.
		const folder = picture?.src.split('/').at(-2);
		for (const name of ['400.webp', 'share.jpg', 'icon-32.png']) {
			expect((await open(`/_/media/public/${folder}/${name}`, editor)).status).toBe(404);
			if (name === '400.webp') continue;
			expect((await open(`/_/media/private/${folder}/${name}`, editor)).status).toBe(404);
		}
	});

	it('moves to another folder when its access changes', async () => {
		const id = await media.upload(photo());
		const before = toKey((await find(id)).image?.src);
		expect(before).toMatch(/^public\//);
		// Kept next to the image, so it has to go too.
		const share = `/_/media/${before.replace('400.webp', 'share.jpg')}`;
		expect((await open(share)).status).toBe(200);

		await setAccess(id, 'private');
		const hidden = await find(id);
		expect(hidden.access).toBe('private');
		const folder = before.split('/')[1] ?? '';
		expect(hidden.image?.src).not.toContain(folder);
		expect(await readdir(join(directory, 'public'))).not.toContain(folder);
		expect((await open(`/_/media/${before}`)).status).toBe(404);
		expect((await open(share)).status).toBe(404);

		await setAccess(id, 'public');
		const shown = await find(id);
		expect(shown.image?.src).toMatch(/^https:\/\/cdn\.test\/public\//);
		expect((await open(`/_/media/${toKey(shown.image?.src)}`)).status).toBe(200);
		expect(await readdir(join(directory, 'private'))).not.toContain(
			hidden.image?.src.split('/')[4]
		);
	});

	it('keeps its name and alt text when only its access changes', async () => {
		const id = await media.upload(photo());
		await media.update(id, { name: 'Harbour', alt: 'Boats' });
		await media.update(id, { access: 'private' });
		const { name, image, access } = await find(id);
		expect([name, image?.alt, access]).toEqual(['Harbour', 'Boats', 'private']);

		await media.update(id, { decorative: true });
		await media.update(id, { access: 'public' });
		expect((await find(id)).decorative).toBe(true);
	});

	it('stays private when it is replaced or renamed', async () => {
		const id = await media.upload(pdf(), 'private');
		await media.replace(id, pdf('New.pdf'));
		await media.update(id, { name: 'Renamed', alt: '' });
		const { url, access } = await find(id);
		expect(access).toBe('private');
		expect((await open(url)).status).toBe(404);
		expect((await open(url, editor)).status).toBe(200);
	});

	it('is left out where visitors would see it, and can be filtered', async () => {
		const id = await media.upload(pdf('Filtered private.pdf'), 'private');
		const other = await media.upload(pdf('Filtered public.pdf'));
		const list = async (options: { usableOnly?: boolean; access?: MediaAccess }) =>
			(
				await media.list({
					search: 'Filtered',
					imagesOnly: false,
					usableOnly: false,
					page: 1,
					order: 'oldest',
					...options
				})
			).items.map(({ id }) => id);
		expect(await list({})).toEqual([id, other]);
		expect(await list({ usableOnly: true })).toEqual([other]);
		expect(await list({ access: 'private' })).toEqual([id]);

		expect([...(await media.getFiles([id, other])).keys()]).toEqual([other]);
		expect((await media.getFiles([id], { includePrivate: true })).size).toBe(1);
	});
});

describe('a file for everyone who is logged in', () => {
	it('is sent to visitors with an account, and leads others to log in', async () => {
		const { url } = await find(await media.upload(pdf(), 'logged-in'));
		for (const who of [visitor, editor]) {
			const response = await open(url, who, '/login');
			expect(await response.text()).toBe('secret');
			expect(response.headers.get('cache-control')).toBe('private, no-store');
		}
		const response = await open(url, undefined, '/login');
		expect(response.status).toBe(302);
		expect(response.headers.get('location')).toBe('/login');
		expect(response.headers.get('cache-control')).toBe('private, no-store');
		// Where visitors can't have accounts.
		expect((await open(url)).status).toBe(404);
	});

	it('can be on a page, unlike a private one', async () => {
		const attachment = await media.upload(pdf(), 'logged-in');
		const post = await items.putDraft('posts', 'members', { title: 'Members', attachment });
		await items.publish(post);
		expect((await appItems.get(posts, post))?.attachment?.name).toBe('Prices.pdf');
		await expect(setAccess(attachment, 'private')).rejects.toThrow(
			'while the Post “Members” has it'
		);
		await setAccess(attachment, 'public');
		await setAccess(attachment, 'logged-in');
		expect((await open((await find(attachment)).url)).status).toBe(404);
	});

	it('is never an image', async () => {
		const REFUSED = 'Images can only be public or private';
		await expect(media.upload(photo(), 'logged-in')).rejects.toThrow(REFUSED);
		const picture = await media.upload(photo());
		await expect(setAccess(picture, 'logged-in')).rejects.toThrow(REFUSED);
		const text = await media.upload(pdf(), 'logged-in');
		await expect(media.replace(text, photo())).rejects.toThrow(REFUSED);
	});
});

describe('what goes live', () => {
	const REFUSED = "is private, so visitors can't see it";

	it('cannot have a private file', async () => {
		const secret = await media.upload(photo(), 'private');
		const settings = createSiteSettingsService(connection.db);
		const layouts = createLayoutService(connection.db, config);

		const post = await items.putDraft('posts', 'secret', { title: 'A', attachment: secret });
		await expect(items.publish(post)).rejects.toThrow(REFUSED);
		const live = await appItems.create(posts, { title: 'Live' }, { publish: true });
		await expect(
			appItems.update(posts, live.id, { attachment: secret }, { live: true })
		).rejects.toThrow(REFUSED);

		const { id: block } = await shared.create({
			name: 'Secret',
			type: 'hero',
			data: { image: secret }
		});
		await expect(shared.publish(block)).rejects.toThrow(REFUSED);

		const { id: empty } = await shared.create({ name: 'Empty', type: 'hero', data: {} });
		const page = { title: 'Page', layout: 'main' };
		for (const [index, input] of [
			{ ...page, blocks: [{ type: 'hero', data: { image: secret } }] },
			{ ...page, blocks: [{ type: 'hero', data: {}, settings: { background: secret } }] },
			// One that goes live with the page, and the settings of another.
			{ ...page, blocks: [{ shared: block }] },
			{ ...page, blocks: [{ shared: empty, settings: { background: secret } }] },
			{ ...page, blocks: [], image: secret }
		].entries()) {
			const id = await pages.saveDraft(`/secret-${index}`, input);
			await expect(pages.publish(id), `page ${index}`).rejects.toThrow(REFUSED);
		}

		await layouts.saveDraft('main', { logo: secret });
		await expect(layouts.publish('main')).rejects.toThrow(REFUSED);
		await layouts.saveDraft('main', {});
		await expect(settings.setFavicon(secret)).rejects.toThrow(REFUSED);
		await expect(settings.setShareImage(secret)).rejects.toThrow(REFUSED);
	});

	it('keeps its files from becoming private, drafts included', async () => {
		const id = await media.upload(pdf());
		const post = await items.putDraft('posts', 'kept', { title: 'Kept', attachment: id });
		await expect(setAccess(id, 'private')).rejects.toThrow('while the Post “Kept” has it');
		expect((await find(id)).access).toBe('public');
		await items.delete(post);

		const own = await items.putDraft('invoices', 'own', { title: 'Own', attachment: id });
		await setAccess(id, 'private');
		await items.delete(own);
	});
});

it('lets private items have private files', async () => {
	const attachment = await media.upload(pdf(), 'private');
	const scan = await media.upload(photo(), 'private');
	const { id } = await appItems.create(invoices, { title: 'One', attachment, scan });
	const item = await appItems.get(invoices, id);
	expect(item?.attachment?.name).toBe('Prices.pdf');
	expect(item?.scan?.width).toBe(400);
});
