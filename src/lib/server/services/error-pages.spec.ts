import { sql } from 'drizzle-orm';
import type { Component } from 'svelte';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import { defineConfig, layout } from '../../core/config.js';
import { defineLayout } from '../../core/definitions.js';
import type { Database } from '../db/index.js';
import { createPageService } from './pages.js';
import { createSiteSettingsService } from './site-settings.js';

/** Nothing is rendered here. */
const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
const config = defineConfig({
	blocks: [],
	layouts: [layout(defineLayout({ name: 'main', label: 'Main', fields: {} }), component)]
});

let db: Database;
let close: (() => Promise<void>) | undefined;
let pages: ReturnType<typeof createPageService>;
let settings: ReturnType<typeof createSiteSettingsService>;

const createPages = () =>
	createPageService(db, config, { getFiles: () => Promise.resolve(new Map()) });

beforeAll(async () => {
	({ db, close } = await connectUnitDatabase('error_pages'));
	pages = createPages();
	settings = createSiteSettingsService(db);
}, 30_000);

afterAll(() => close?.());

it('finds the page for errors once it is published, and only there', async () => {
	expect(await pages.getErrorPage()).toBeUndefined();

	const id = await pages.saveDraft('/error', { title: 'Oops', layout: 'main', blocks: [] });
	await settings.setErrorPage(id);
	expect(await pages.getErrorPage()).toBeUndefined();
	expect((await settings.get()).errorPage).toEqual({ id, path: '/error', status: 'draft' });

	await pages.publish(id);
	expect((await pages.getErrorPage())?.title).toBe('Oops');
	expect(await pages.getNotFound()).toBeUndefined();
	expect((await settings.get()).errorPage?.status).toBe('published');

	expect(await pages.getPublished('/error')).toBeUndefined();
	expect(await pages.isLive('/error')).toBe(false);
	expect(await pages.listLive()).toEqual([]);
	await expect(pages.delete(id)).rejects.toThrow('Choose another one');
});

it('has the last page while the database fails', async () => {
	const kept = createPages();
	const empty = createPages();
	await kept.keepErrorPage();

	const log = vi.spyOn(console, 'error').mockImplementation(() => {});
	await db.execute(sql`alter table cms.pages rename to gone`);
	try {
		expect((await kept.getErrorPage())?.title).toBe('Oops');
		expect(await empty.getErrorPage()).toBeUndefined();
		await expect(empty.keepErrorPage()).resolves.toBeUndefined();
	} finally {
		await db.execute(sql`alter table cms.gone rename to pages`);
		log.mockRestore();
	}
});
