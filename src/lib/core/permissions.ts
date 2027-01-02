import { m } from '../paraglide/messages.js';
import { getLabel } from './labels.js';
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
			label: m.content(),
			areas: [
				{
					label: m.pages(),
					permissions: {
						edit: 'pages.edit',
						publish: 'pages.publish',
						delete: 'pages.delete'
					}
				},
				{
					label: m.shared_blocks(),
					permissions: {
						edit: 'shared-blocks.edit',
						publish: 'shared-blocks.publish',
						delete: 'shared-blocks.delete'
					}
				},
				{
					label: m.layouts(),
					permissions: { edit: 'layouts.edit', publish: 'layouts.publish' }
				}
			]
		},
		...(collections.length
			? [
					{
						label: m.collections(),
						areas: [
							{
								label: m.all_collections(),
								description: m.also_those_that_are_added_later_view(),
								permissions: collectionPermissions(ALL_COLLECTIONS, ACTIONS)
							},
							...collections.map((collection) => ({
								label: getLabel(collection),
								...(collection.private && { description: m.private_collection() }),
								permissions: collectionPermissions(collection.name, getActions(collection)),
								collection
							}))
						]
					}
				]
			: []),
		{
			label: m.files(),
			areas: [
				{
					label: m.media(),
					description: m.publish_is_for_replacing_files_and_changing(),
					permissions: {
						edit: 'media.edit',
						publish: 'media.publish',
						delete: 'media.delete'
					}
				},
				{
					label: m.private_media(),
					description: m.without_this_private_files_are_left_out(),
					permissions: { view: 'private-media.view' }
				},
				{
					label: m.uploads(),
					description: m.what_visitors_sent(),
					permissions: { view: 'uploads.view', delete: 'uploads.delete' }
				}
			]
		},
		{
			label: m.site(),
			areas: [
				{
					label: m.redirects(),
					description: m.changes_work_at_once(),
					permissions: { edit: 'redirects.edit' }
				},
				{
					label: m.seo_check(),
					description: m.also_the_seo_panel_of_pages_and(),
					permissions: { view: 'seo-check.view' }
				},
				{
					label: m.search_performance(),
					description: m.the_numbers_of_google(),
					permissions: { view: 'search-performance.view' }
				},
				{
					label: m.seo_settings(),
					description: m.also_the_connection_to_google_changes_work(),
					permissions: { edit: 'seo-settings.edit' }
				},
				{
					label: m.site_settings(),
					description: m.changes_work_at_once(),
					permissions: { edit: 'site-settings.edit' }
				},
				{
					label: m.users(),
					description: m.also_visitors_with_an_account_only_admins(),
					permissions: { view: 'users.view' }
				}
			]
		}
	];
}
