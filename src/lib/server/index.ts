// Makes SvelteKit refuse to load this entry in the browser.
import '$app/server';
import type { Handle } from '@sveltejs/kit/hooks';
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
	const services = () => openServices(options);

	return {
		handle: ({ event, resolve }) => {
			provideServices(event.locals, services);
			return resolve(event);
		},
		services,
		close: () => closeConnection(options.databaseUrl)
	};
}
