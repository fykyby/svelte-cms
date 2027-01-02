import type { CollectionDefinition } from './definitions.js';
import { ADMIN_ROLE, type AdminUser } from './users.js';

/** What a role can do with something. Not everything has all of them. */
export const ACTIONS = ['view', 'edit', 'publish', 'delete'] as const;

export type Action = (typeof ACTIONS)[number];

/** For the collections that the app has, and those that it adds later. */
export const ALL_COLLECTIONS = '*';

/** What can be allowed besides the collections, which only the config knows. */
const PERMISSIONS = [
	'pages.edit',
	'pages.publish',
	'pages.delete',
	'shared-blocks.edit',
	'shared-blocks.publish',
	'shared-blocks.delete',
	'layouts.edit',
	'layouts.publish',
	'media.edit',
	'media.publish',
	'media.delete',
	'private-media.view',
	'uploads.view',
	'uploads.delete',
	'redirects.edit',
	'seo-check.view',
	'search-performance.view',
	'users.view',
	'site-settings.edit',
	'seo-settings.edit'
] as const;

/** Managing users and roles isn't one, only seeing the users: whoever can do that could make themselves an admin. */
export type Permission = (typeof PERMISSIONS)[number] | `collections/${string}.${Action}`;

export const itemPermission = (collection: string, action: Action): Permission =>
	`collections/${collection}.${action}`;

const COLLECTION_PERMISSION = new RegExp(`^collections/.+\\.(?:${ACTIONS.join('|')})$`);

/** Also true for collections that are no longer in the config, as they can come back. */
export const isPermission = (value: string): value is Permission =>
	(PERMISSIONS as readonly string[]).includes(value) || COLLECTION_PERMISSION.test(value);

type Holder = Pick<AdminUser, 'role' | 'permissions'>;

/** What decides who can do what with the items of a collection. */
export type GuardedCollection = Pick<CollectionDefinition, 'name' | 'private'>;

/** Whether someone can do something. Use `canUseItems` for those of a collection. */
export const can = (user: Holder, permission: Permission): boolean =>
	user.role === ADMIN_ROLE || user.permissions.includes(permission);

/**
 * Whether someone can do something with the items of a collection. Everyone can see those of public
 * ones. What is in private ones is often personal, so nothing can be done with them without `view`.
 */
export function canUseItems(
	user: Holder,
	{ name, private: isPrivate }: GuardedCollection,
	action: Action
): boolean {
	const allows = (wanted: Action) =>
		can(user, itemPermission(ALL_COLLECTIONS, wanted)) || can(user, itemPermission(name, wanted));

	if (isPrivate) return allows('view') && (action === 'view' || allows(action));
	return action === 'view' || allows(action);
}

/** A row in the table of what a role can do. */
export interface PermissionArea {
	label: string;
	/** What isn't clear from its actions. */
	description?: string;
	permissions: Partial<Record<Action, Permission>>;
	/** Set for a collection, whose permissions can also come from those for all collections. */
	collection?: GuardedCollection;
}

const collectionPermissions = (name: string, actions: readonly Action[]) =>
	Object.fromEntries(actions.map((action) => [action, itemPermission(name, action)]));

/** What private items have depends on the collection: they are never published. */
function getActions({ private: isPrivate, readOnly }: CollectionDefinition): Action[] {
	if (!isPrivate) return ['edit', 'publish', 'delete'];
	return readOnly ? ['view', 'delete'] : ['view', 'edit', 'delete'];
}

/** Everything that a role can be allowed to do, in groups. */
export function listPermissionAreas(
	collections: readonly CollectionDefinition[]
): { label: string; areas: PermissionArea[] }[] {
	return [
		{
			label: 'Content',
			areas: [
				{
					label: 'Pages',
					permissions: {
						edit: 'pages.edit',
						publish: 'pages.publish',
						delete: 'pages.delete'
					}
				},
				{
					label: 'Shared Blocks',
					permissions: {
						edit: 'shared-blocks.edit',
						publish: 'shared-blocks.publish',
						delete: 'shared-blocks.delete'
					}
				},
				{
					label: 'Layouts',
					permissions: { edit: 'layouts.edit', publish: 'layouts.publish' }
				}
			]
		},
		...(collections.length
			? [
					{
						label: 'Collections',
						areas: [
							{
								label: 'All Collections',
								description: 'Also those that are added later. View is for private ones.',
								permissions: collectionPermissions(ALL_COLLECTIONS, ACTIONS)
							},
							...collections.map((collection) => ({
								label: collection.label,
								...(collection.private && { description: 'Private' }),
								permissions: collectionPermissions(collection.name, getActions(collection)),
								collection
							}))
						]
					}
				]
			: []),
		{
			label: 'Files',
			areas: [
				{
					label: 'Media',
					description: 'Publish is for replacing files and changing who can open them.',
					permissions: {
						edit: 'media.edit',
						publish: 'media.publish',
						delete: 'media.delete'
					}
				},
				{
					label: 'Private Media',
					description: 'Without this, private files are left out everywhere.',
					permissions: { view: 'private-media.view' }
				},
				{
					label: 'Uploads',
					description: 'What visitors sent',
					permissions: { view: 'uploads.view', delete: 'uploads.delete' }
				}
			]
		},
		{
			label: 'Site',
			areas: [
				{
					label: 'Redirects',
					description: 'Changes work at once.',
					permissions: { edit: 'redirects.edit' }
				},
				{
					label: 'SEO Check',
					description: 'Also the SEO panel of pages and items',
					permissions: { view: 'seo-check.view' }
				},
				{
					label: 'Search Performance',
					description: 'The numbers of Google',
					permissions: { view: 'search-performance.view' }
				},
				{
					label: 'SEO Settings',
					description: 'Also the connection to Google. Changes work at once.',
					permissions: { edit: 'seo-settings.edit' }
				},
				{
					label: 'Site Settings',
					description: 'Changes work at once.',
					permissions: { edit: 'site-settings.edit' }
				},
				{
					label: 'Users',
					description: 'Also visitors with an account. Only admins can change them.',
					permissions: { view: 'users.view' }
				}
			]
		}
	];
}
