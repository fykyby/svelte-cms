import { describe, expect, it } from 'vitest';
import { defineCollection } from './definitions.js';
import { can, canUseItems, isPermission, listPermissionAreas } from './permissions.js';

const posts = defineCollection({ name: 'posts', label: 'Posts', fields: {} });
const notes = defineCollection({ name: 'notes', label: 'Notes', private: true, fields: {} });
const messages = defineCollection({
	name: 'messages',
	label: 'Messages',
	private: true,
	readOnly: true,
	fields: {}
});

const withRole = (...permissions: string[]) => ({ role: 'writer', permissions });
const admin = { role: 'admin', permissions: [] };

it('lets admins do everything, and others only what their role says', () => {
	expect(can(admin, 'site-settings.edit')).toBe(true);
	expect(canUseItems(admin, messages, 'delete')).toBe(true);
	expect(can(withRole('pages.edit'), 'pages.edit')).toBe(true);
	expect(can(withRole('pages.edit'), 'pages.publish')).toBe(false);
});

describe('items', () => {
	it('can be seen by everyone if they are public', () => {
		expect(canUseItems(withRole(), posts, 'view')).toBe(true);
		expect(canUseItems(withRole(), posts, 'edit')).toBe(false);
		expect(canUseItems(withRole('collections/posts.edit'), posts, 'edit')).toBe(true);
		expect(canUseItems(withRole('collections/posts.edit'), posts, 'publish')).toBe(false);
	});

	it('need `view` for everything if they are private', () => {
		expect(canUseItems(withRole(), notes, 'view')).toBe(false);
		expect(canUseItems(withRole('collections/notes.edit'), notes, 'edit')).toBe(false);
		const both = withRole('collections/notes.view', 'collections/notes.edit');
		expect(canUseItems(both, notes, 'edit')).toBe(true);
		expect(canUseItems(both, notes, 'delete')).toBe(false);
	});

	it('have what is allowed for all collections', () => {
		expect(canUseItems(withRole('collections/*.edit'), posts, 'edit')).toBe(true);
		// Private ones aren't shown by accident.
		expect(canUseItems(withRole('collections/*.edit'), notes, 'edit')).toBe(false);
		expect(canUseItems(withRole('collections/*.view'), notes, 'view')).toBe(true);
	});
});

it('knows which permissions there are', () => {
	for (const value of ['pages.edit', 'users.view', 'collections/*.view', 'collections/gone.edit']) {
		expect(isPermission(value)).toBe(true);
	}
	// Whoever could manage users could make themselves an admin.
	for (const value of ['users.edit', 'pages.view', 'collections/posts.own', 'collections/.edit']) {
		expect(isPermission(value)).toBe(false);
	}
});

it('lists what each collection has', () => {
	const areas = listPermissionAreas([posts, notes, messages]).flatMap(({ areas }) => areas);
	const actionsOf = (label: string) =>
		Object.keys(areas.find((area) => area.label === label)?.permissions ?? {});
	expect(actionsOf('Posts')).toEqual(['edit', 'publish', 'delete']);
	expect(actionsOf('Notes')).toEqual(['view', 'edit', 'delete']);
	expect(actionsOf('Messages')).toEqual(['view', 'delete']);
	const all = areas.flatMap(({ permissions }) => Object.values(permissions));
	expect(all.filter((permission) => !isPermission(permission))).toEqual([]);
	expect(listPermissionAreas([]).map(({ label }) => label)).not.toContain('Collections');
});
