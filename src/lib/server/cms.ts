import type { CmsConfig } from '../core/config.js';
import type { AuthOptions } from './auth.js';
import { connect } from './db/index.js';
import { createAuthService, type AuthService } from './services/auth.js';
import { createLayoutService, type LayoutService } from './services/layouts.js';
import { createPageService, type PageService } from './services/pages.js';
import { createRedirectService, type RedirectService } from './services/redirects.js';

export interface CmsOptions extends AuthOptions {
	config: CmsConfig;
	/** Postgres connection string. The CMS creates and updates its own tables there. */
	databaseUrl: string;
}

export interface Services {
	auth: AuthService;
	pages: PageService;
	layouts: LayoutService;
	redirects: RedirectService;
}

type Connection = ReturnType<typeof connect>;

/**
 * Open connections by database URL. They are kept on `globalThis` because the dev server runs this
 * module again after an edit, and each run would otherwise open another connection pool.
 */
const store = globalThis as { [key: symbol]: Map<string, Connection> | undefined };
const connections = (store[Symbol.for('@fykyby/svelte-cms/connections')] ??= new Map<
	string,
	Connection
>());

/** Connects on first use. A failed attempt isn't kept, so the next request tries again. */
function getConnection(url: string): Connection {
	let connection = connections.get(url);

	if (!connection) {
		connection = connect(url);
		connections.set(url, connection);
		connection.catch(() => connections.delete(url));
	}

	return connection;
}

export async function openServices(options: CmsOptions): Promise<Services> {
	for (const name of ['databaseUrl', 'secret', 'origin'] as const) {
		if (!options[name]) throw new Error(`createCms: \`${name}\` is empty`);
	}

	const { db } = await getConnection(options.databaseUrl);

	return {
		auth: createAuthService(db, options),
		pages: createPageService(db, options.config),
		layouts: createLayoutService(db, options.config),
		redirects: createRedirectService(db)
	};
}

export async function closeConnection(url: string): Promise<void> {
	const connection = connections.get(url);
	connections.delete(url);
	await (await connection)?.close();
}
