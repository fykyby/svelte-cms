// Makes SvelteKit refuse to load this entry in the browser.
import '$app/server';
import type { Handle } from '@sveltejs/kit/hooks';
import { ADMIN_PATH } from '../core/paths.js';
import { closeConnection, openServices, type CmsOptions, type Services } from './cms.js';
import { provideServices } from './context.js';

export type { CmsOptions, Services };

export interface Cms {
	/** Goes in `src/hooks.server.ts`. The CMS's remote functions need it. */
	handle: Handle;
	/** Reads and writes content from server code, such as a seed script. Checks no permissions. */
	services: () => Promise<Services>;
	/** Closes the database connection, so that a script can end. */
	close: () => Promise<void>;
}

export function createCms(options: CmsOptions): Cms {
	let opened: Promise<Services> | undefined;

	const services = () => {
		opened ??= openServices(options).catch((error: unknown) => {
			// The next request tries again.
			opened = undefined;
			throw error;
		});
		return opened;
	};

	return {
		handle: async ({ event, resolve }) => {
			provideServices(event.locals, services);

			if (event.route.id?.startsWith(ADMIN_PATH)) {
				await (await services()).auth.renewSession(event);
			}

			return resolve(event);
		},
		services,
		close: async () => {
			opened = undefined;
			await closeConnection(options.databaseUrl);
		}
	};
}
