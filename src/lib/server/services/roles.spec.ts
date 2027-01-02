import type { Component } from 'svelte';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import { block, defineConfig, layout } from '../../core/config.js';
import { defineBlock, defineCollection, defineLayout } from '../../core/definitions.js';
import { text } from '../../core/fields.js';
import { isPermission, listPermissionAreas } from '../../core/permissions.js';
import { invitations, user } from '../db/schema.js';
import { createItemService } from './items.js';
import { createPageService } from './pages.js';
import { createRoleService } from './roles.js';
import { createSharedBlockService } from './shared-blocks.js';

const fields = { title: text() };
/** Nothing is rendered here. */
const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
const config = defineConfig({
	blocks: [block(defineBlock({ name: 'cta', label: 'CTA', fields }), component)],
	layouts: [layout(defineLayout({ name: 'main', label: 'Main', fields: {} }), component)],
	collections: [defineCollection({ name: 'posts', label: 'Posts', fields })]
});

let connection: Awaited<ReturnType<typeof connectUnitDatabase>>;
let roles: ReturnType<typeof createRoleService>;
let pages: ReturnType<typeof createPageService>;

beforeAll(async () => {
	connection = await connectUnitDatabase('roles');
	const { db } = connection;
	roles = createRoleService(db);
	pages = createPageService(db, config, { getFiles: () => Promise.resolve(new Map()) });
}, 30_000);
afterAll(() => connection?.close());

it('starts with editors, who can do what they always could', async () => {
	const [editor, ...others] = await roles.list();
	expect(others).toEqual([]);
	expect(editor).toMatchObject({ id: 'editor', name: 'Editor', users: 0 });
	expect(editor?.permissions.every(isPermission)).toBe(true);

	// Everything, apart from what only admins had.
	const all = listPermissionAreas([])
		.flatMap(({ areas }) => areas)
		.flatMap(({ permissions }) => Object.values(permissions));
	const missing = all.filter((permission) => !editor?.permissions.includes(permission));
	expect(missing.sort()).toEqual(['seo-settings.edit', 'site-settings.edit', 'users.view']);
	for (const action of ['view', 'edit', 'publish', 'delete']) {
		expect(editor?.permissions).toContain(`collections/*.${action}`);
	}
});

it('creates, copies, changes and deletes roles', async () => {
	const writer = await roles.create({ name: 'Writer' });
	expect(await roles.get(writer)).toEqual({ id: writer, name: 'Writer', permissions: [] });
	await expect(roles.create({ name: 'Writer' })).rejects.toThrow('already a role with this name');

	const permissions = ['pages.edit', 'pages.edit', 'layouts.edit'];
	await roles.save({ id: writer, name: 'Author', permissions });
	const copy = await roles.create({ name: 'Copy', copyOf: writer });
	expect(await roles.get(copy)).toMatchObject({ permissions: ['layouts.edit', 'pages.edit'] });
	expect((await roles.list()).map(({ name }) => name)).toEqual(['Author', 'Copy', 'Editor']);

	await roles.delete(copy);
	expect(await roles.get(copy)).toBeUndefined();
	await expect(roles.save({ id: copy, name: 'Gone', permissions })).rejects.toThrow('no longer');
	await expect(roles.create({ name: 'Gone', copyOf: copy })).rejects.toThrow('no longer');
	await roles.delete(writer);
});

it('keeps a role that someone has or was invited with', async () => {
	const { db } = connection;
	const role = await roles.create({ name: 'Used' });
	await db.insert(user).values({ id: 'grace', name: 'Grace', email: 'grace@a.test', role });
	await expect(roles.delete(role)).rejects.toThrow('Someone has this role');
	await db.delete(user);
	await db.insert(invitations).values({
		email: 'joan@a.test',
		role,
		tokenHash: 'hash',
		expiresAt: new Date(Date.now() + 60_000)
	});
	expect((await roles.list()).find(({ id }) => id === role)?.users).toBe(1);
	await expect(roles.delete(role)).rejects.toThrow('Someone has this role');
	await db.delete(invitations);
	await roles.delete(role);
});

it('only moves what is not live without the permission to publish', async () => {
	const items = createItemService(connection.db, config);
	const settings = { title: 'Page', layout: 'main', blocks: [] };
	const id = await pages.saveDraft('/before', settings);
	const draft = await pages.getDraft(id);
	if (!draft) throw new Error('The page is missing');
	const move = (path: string) => pages.updateSettings(id, { ...draft, path }, { onlyDrafts: true });

	await move('/moved');
	await pages.publish(id);
	await expect(move('/after')).rejects.toThrow();
	expect((await pages.getDraft(id))?.path).toBe('/moved');
	// Its other settings wait in the draft.
	await move('/moved');

	const item = await items.putDraft('posts', 'first', { title: 'First' });
	await items.move(item, 'second', { onlyDrafts: true });
	await items.publish(item);
	await expect(items.move(item, 'third', { onlyDrafts: true })).rejects.toThrow();
	await items.move(item, 'second', { onlyDrafts: true });
	await items.move(item, 'third');
});

it('only publishes new shared blocks with a page if the role can publish them', async () => {
	const shared = createSharedBlockService(connection.db, config);
	const { id: sharedId } = await shared.create({ name: 'Join', type: 'cta', data: {} });
	const blocks = [{ shared: sharedId }];
	const id = await pages.saveDraft('/shared', { title: 'Page', layout: 'main', blocks });

	await expect(pages.publish(id, undefined, { withShared: false })).rejects.toThrow('Join');
	expect((await shared.getDraft(sharedId))?.status).toBe('draft');
	await pages.publish(id);
	expect((await shared.getDraft(sharedId))?.status).toBe('published');
	// Nothing new goes live with it now.
	await pages.publish(id, undefined, { withShared: false });
});
