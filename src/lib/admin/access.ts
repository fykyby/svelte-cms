import { getContext, setContext } from 'svelte';
import {
	can,
	canUseItems,
	type Action,
	type GuardedCollection,
	type Permission
} from '../core/permissions.js';
import { ADMIN_ROLE, type AdminUser } from '../core/users.js';

const KEY = Symbol('access');

/** Says what the signed-in user can do, to hide the rest. The server checks it again. */
export class Access {
	readonly #getUser: () => AdminUser;

	constructor(getUser: () => AdminUser) {
		this.#getUser = getUser;
	}

	get isAdmin(): boolean {
		return this.#getUser().role === ADMIN_ROLE;
	}

	can(...permissions: Permission[]): boolean {
		return permissions.some((permission) => can(this.#getUser(), permission));
	}

	canUseItems(collection: GuardedCollection, action: Action): boolean {
		return canUseItems(this.#getUser(), collection, action);
	}
}

export const provideAccess = (getUser: () => AdminUser): Access =>
	setContext(KEY, new Access(getUser));

export const getAccess = (): Access => getContext<Access>(KEY);
