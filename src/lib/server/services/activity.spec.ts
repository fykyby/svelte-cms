import type { Component } from 'svelte';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import { defineConfig, layout } from '../../core/config.js';
import { defineCollection, defineLayout } from '../../core/definitions.js';
import { text } from '../../core/fields.js';
import { draftTabs, user } from '../db/schema.js';
import { createActivityService } from './activity.js';
import { createItemService } from './items.js';
import { createLayoutService } from './layouts.js';

const posts = defineCollection({ name: 'posts', label: 'Posts', fields: { title: text() } });
const main = defineLayout({ name: 'main', label: 'Main', fields: { footer: text() } });
/** Nothing is rendered here. */
const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
const config = defineConfig({
	blocks: [],
	layouts: [layout(main, component)],
	collections: [posts]
});

let connection: Awaited<ReturnType<typeof connectUnitDatabase>>;

beforeAll(async () => {
	connection = await connectUnitDatabase('activity');
	await connection.db.insert(user).values(
		['Ada', 'Ben'].map((name) => ({
			id: name.toLowerCase(),
			name,
			email: `${name.toLowerCase()}@example.test`
		}))
	);
}, 30_000);

afterAll(() => connection?.close());

it('tells editors who else has a draft open, and who saved it', async () => {
	const { db } = connection;
	const activity = createActivityService(db);
	const items = createItemService(db, config);
	const id = await items.putDraft('posts', 'watched', { title: 'Old' });
	const other = await items.putDraft('posts', 'other', { title: 'Other' });
	const post = { kind: 'item', id } as const;

	expect(await activity.watch({ ...post, tab: 'a1' }, 'ada')).toEqual({
		revision: 1,
		savedBy: null,
		others: []
	});
	await activity.watch({ ...post, tab: 'a2' }, 'ada');
	await activity.watch({ ...post, id: other, tab: 'b1' }, 'ben');
	expect((await activity.watch({ ...post, tab: 'a1' }, 'ada'))?.others).toEqual([
		{ name: 'Ada', self: true }
	]);

	await items.saveDraft(id, { title: 'New' }, 1, 'ada');
	expect(await activity.watch({ ...post, tab: 'b2' }, 'ben')).toEqual({
		revision: 2,
		savedBy: { name: 'Ada', self: false },
		others: [{ name: 'Ada', self: false }]
	});

	// Closed a while ago.
	await db
		.update(draftTabs)
		.set({ seenAt: new Date(Date.now() - 60_000) })
		.where(eq(draftTabs.userId, 'ada'));
	expect((await activity.watch({ ...post, tab: 'b2' }, 'ben'))?.others).toEqual([]);
	expect(await db.$count(draftTabs, eq(draftTabs.userId, 'ada'))).toBe(0);
});

it("doesn't let anyone use the tab of someone else", async () => {
	const { db } = connection;
	const activity = createActivityService(db);
	await activity.watch({ kind: 'layout', id: 'main', tab: 'c1' }, 'ada');
	await activity.watch({ kind: 'layout', id: 'main', tab: 'c1' }, 'ben');

	const [row] = await db.select().from(draftTabs).where(eq(draftTabs.tab, 'c1'));
	expect(row?.userId).toBe('ada');
});

it('forgets a tab once its own user leaves', async () => {
	const activity = createActivityService(connection.db);
	const layout = { kind: 'layout', id: 'main' } as const;
	const watch = (tab: string, user: string, replaces?: string) =>
		activity.watch({ ...layout, tab, replaces }, user);
	const leave = (tab: string, user: string) => activity.leave({ ...layout, tab }, user);
	const seesAda = async () =>
		(await watch('e2', 'ben'))?.others.some(({ name, self }) => name === 'Ada' && !self);
	await leave('c1', 'ada');
	await watch('e1', 'ada');

	await leave('e1', 'ben');
	expect(await seesAda()).toBe(true);
	await leave('e1', 'ada');
	expect(await seesAda()).toBe(false);

	// What it sent before can arrive after that, even if it is the first that the server hears of it.
	await watch('e1', 'ada');
	expect(await seesAda()).toBe(false);
	await leave('e3', 'ada');
	await watch('e3', 'ada');
	expect(await seesAda()).toBe(false);

	// After a refresh, the message of the old page can still be on its way.
	await watch('e4', 'ada');
	expect(await seesAda()).toBe(true);
	await watch('e5', 'ada', 'e4');
	expect(await seesAda()).toBe(true);
	await leave('e5', 'ada');
	expect(await seesAda()).toBe(false);
});

it('knows layouts without content, and nothing that is gone', async () => {
	const activity = createActivityService(connection.db);
	expect((await activity.watch({ kind: 'layout', id: 'main', tab: 'd1' }, 'ada'))?.revision).toBe(
		0
	);
	for (const id of ['nonsense', '7b7bd4b4-7dd0-4c5e-9d5e-0a8d7f3b1c11']) {
		expect(await activity.watch({ kind: 'page', id, tab: 'd2' }, 'ada')).toBeUndefined();
	}
});

it('has another version of the site after every change', async () => {
	const { db } = connection;
	const activity = createActivityService(db);
	const items = createItemService(db, config);
	const layouts = createLayoutService(db, config);
	let before = await activity.getSiteVersion();
	expect(await activity.getSiteVersion()).toBe(before);

	let id = '';
	for (const change of [
		async () => (id = await items.putDraft('posts', 'versioned', { title: 'One' })),
		() => items.saveDraft(id, { title: 'Two' }),
		() => items.publish(id),
		() => items.move(id, 'moved'),
		() => items.delete(id),
		() => layouts.saveDraft('main', { footer: 'Text' })
	]) {
		await change();
		const after = await activity.getSiteVersion();
		expect(after).not.toBe(before);
		before = after;
	}
});
