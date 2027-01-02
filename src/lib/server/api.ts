import { invalid } from '@sveltejs/kit';
import { getRequestEvent } from '$app/server';
import type { CollectionDefinition } from '../core/definitions.js';
import type { Fields } from '../core/fields.js';
import type { ItemList } from '../core/items.js';
import { visitorAuth, type VisitorAuthApi } from './auth-api.js';
import { getServices } from './context.js';
import type { AppEmail } from './email/app-email.js';
import type { AppFileService } from './services/app-files.js';
import type {
	AppItem,
	CreateOptions,
	ItemInput,
	ListOptions,
	ReadOptions,
	UpdateOptions
} from './services/app-items.js';
import type { OwnerOptions } from './services/owners.js';
import type { AppPage } from './services/pages.js';

/** The items of one collection. */
export interface ItemsApi<F extends Fields> {
	/** Part of the list. What is live, unless `version` is `draft`. */
	list(options?: ListOptions<F>): Promise<ItemList<AppItem<F>>>;
	/** One item, by its id or `{ slug }`. Undefined if there is none, or it isn't live. */
	get(by: string | { slug: string }, options?: ReadOptions): Promise<AppItem<F> | undefined>;
	/** Adds a draft, or with `publish` a live item. Throws a `ContentError` if a value is wrong. */
	create(values: ItemInput<F>, options?: CreateOptions): Promise<{ id: string; slug: string }>;
	/**
	 * Changes only these fields, in the draft, and with `live` in what visitors see too. False if there
	 * is no such item, as with the ones below.
	 */
	update(id: string, values: ItemInput<F>, options?: UpdateOptions): Promise<boolean>;
	/** Makes the whole draft live, also what an editor hasn't finished yet. */
	publish(id: string, options?: OwnerOptions): Promise<boolean>;
	unpublish(id: string, options?: OwnerOptions): Promise<boolean>;
	/** Changes the slug, and with it the address, at once. */
	move(id: string, slug: string, options?: OwnerOptions): Promise<boolean>;
	/** Removes the item for good. */
	delete(id: string, options?: OwnerOptions): Promise<boolean>;
}

interface LimitOptions {
	/** How often it can be done. */
	max: number;
	/** In how much time. */
	minutes: number;
	/** Who or what is counted, such as an email address. Defaults to the visitor's IP address. */
	by?: string;
	/** What the form says once there were too many. */
	message?: string;
}

export interface CmsApi {
	/** The accounts of visitors. Only works with `visitors` in `createCms`. */
	auth: VisitorAuthApi;
	/** Reads and changes the items of a collection, like `cms.items(posts).get(id)`. */
	items<F extends Fields>(collection: CollectionDefinition<F>): ItemsApi<F>;
	/** The live pages. Only editors can change them. */
	pages: {
		/** All of them, by their path. Those that show the items of a collection aren't among them. */
		list(): Promise<AppPage[]>;
		get(path: string): Promise<AppPage | undefined>;
	};
	/**
	 * Keeps what visitors upload, apart from the media library and always as it is. Files are private
	 * unless you say otherwise: only the user they belong to and those who can use the admin panel can
	 * download them. Save the id in a `file()` field of an item: they are deleted with the last item that
	 * has them.
	 */
	files: AppFileService;
	/** Sends an email the way the app passed to `createCms`. Throws if that fails. */
	sendEmail(email: AppEmail): Promise<void>;
	/**
	 * Call it first in every form that visitors can send, as they can also be sent by a script. Stops
	 * the form with a message if it was sent too often. `name` says what is counted.
	 */
	limit(name: string, options: LimitOptions): Promise<void>;
}

/**
 * What the app's own remote functions can do with the CMS. It checks no permissions: a remote function
 * is public, so it has to check who calls it and what they send. Only works during a request, with the
 * `handle` of `createCms` in `src/hooks.server.ts`.
 */
export const cms: CmsApi = {
	auth: visitorAuth,

	items: (collection) => ({
		list: async (options) => (await getServices()).appItems.list(collection, options),
		get: async (by, options) => (await getServices()).appItems.get(collection, by, options),
		create: async (values, options) =>
			(await getServices()).appItems.create(collection, values, options),
		update: async (id, values, options) =>
			(await getServices()).appItems.update(collection, id, values, options),
		publish: async (id, options) => (await getServices()).appItems.publish(collection, id, options),
		unpublish: async (id, options) =>
			(await getServices()).appItems.unpublish(collection, id, options),
		move: async (id, slug, options) =>
			(await getServices()).appItems.move(collection, id, slug, options),
		delete: async (id, options) => (await getServices()).appItems.delete(collection, id, options)
	}),

	pages: {
		list: async () => (await getServices()).pages.listLive(),
		get: async (path) => (await (await getServices()).pages.listLive(path))[0]
	},

	files: {
		upload: async (file, options) => (await getServices()).appFiles.upload(file, options),
		get: async (id, options) => (await getServices()).appFiles.get(id, options),
		delete: async (id, options) => (await getServices()).appFiles.delete(id, options),
		getLink: async (file, options) => (await getServices()).appFiles.getLink(file, options)
	},

	sendEmail: async (email) => (await getServices()).sendEmail(email),

	async limit(
		name,
		{ max, minutes, by, message = 'Too many attempts. Wait a few minutes and try again.' }
	) {
		const { limiter } = await getServices();
		const key = JSON.stringify([name, by ?? getRequestEvent().getClientAddress()]);
		if (!limiter.allow(key, { max, minutes })) invalid(message);
	}
};
