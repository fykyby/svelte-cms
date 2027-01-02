import type { CmsConfig } from '../core/config.js';
import type { AuthOptions } from './auth.js';
import { connect } from './db/index.js';
import { migrateSavedContent } from './services/content-migrations.js';
import { createAuthService, type AuthService } from './services/auth.js';
import { localFiles } from './media/local-files.js';
import type { MediaStorage } from './media/storage.js';
import { sendAppEmail, type AppEmail } from './email/app-email.js';
import { createLimiter, type Limiter } from './limiter.js';
import { readUploadLimit } from './media/upload-limit.js';
import type { SearchConsole } from './google/search-console.js';
import { createActivityService, type ActivityService } from './services/activity.js';
import { createAppFileService, type AppFileService } from './services/app-files.js';
import { createAppItemService, type AppItemService } from './services/app-items.js';
import { createDashboardService, type DashboardService } from './services/dashboard.js';
import { createItemService, type ItemService } from './services/items.js';
import { createLayoutService, type LayoutService } from './services/layouts.js';
import { createLinkService, type LinkService } from './services/links.js';
import { createMediaService, type MediaService } from './services/media.js';
import {
	createPageCacheService,
	type PageCacheOptions,
	type PageCacheService
} from './services/page-cache.js';
import { createPageService, type PageService } from './services/pages.js';
import { createRedirectService, type RedirectService } from './services/redirects.js';
import { createRoleService, type RoleService } from './services/roles.js';
import { createSearchEngineService, type SearchEngineService } from './services/search-engines.js';
import { createSearchFocusService, type SearchFocusService } from './services/search-focus.js';
import {
	createSearchConnectionService,
	type SearchConnectionService
} from './services/search-connection.js';
import {
	createSearchPerformanceService,
	type SearchPerformanceService
} from './services/search-performance.js';
import { createSeoService, type SeoService } from './services/seo.js';
import { createSiteSettingsService, type SiteSettingsService } from './services/site-settings.js';
import { createSharedBlockService, type SharedBlockService } from './services/shared-blocks.js';
import { createUploadService, type UploadService } from './services/uploads.js';
import { createUserService, type UserService } from './services/users.js';
import { createVisitorService, type VisitorService } from './services/visitors.js';
import { checkVisitorOptions } from './visitors.js';

export interface CmsOptions extends AuthOptions {
	config: CmsConfig;
	/** Postgres connection string. The CMS creates and updates its own tables there. */
	databaseUrl: string;
	/** Where uploaded files are kept: `localFiles(…)` or `s3(…)`. Defaults to a `media` folder. */
	storage?: MediaStorage;
	/**
	 * The largest file that can be uploaded: bytes, or text like `20M`. Defaults to `100M`. The
	 * server has a limit of its own, `BODY_SIZE_LIMIT`: set it, and pass the same value here.
	 */
	maxUploadSize?: string | number;
	/**
	 * What is kept in memory until something that is live changes. Left out, it is the content of pages.
	 * `true` or options also keep finished pages, for visitors who aren't logged in. Only for apps whose
	 * components show everyone the same: what doesn't come from live content, such as other data, cookies
	 * or a private collection, can be as old as the site settings say. `false` keeps nothing. Admins can
	 * turn it off too. Not used by the dev server.
	 */
	pageCache?: boolean | PageCacheOptions;
	/** Shows how people find the site in Google: `searchConsole(…)`. Left out, the admin only says how. */
	searchConsole?: SearchConsole;
}

export interface Services {
	activity: ActivityService;
	/** Items for the app's own code. */
	appFiles: AppFileService;
	appItems: AppItemService;
	auth: AuthService;
	dashboard: DashboardService;
	pageCache: PageCacheService;
	pages: PageService;
	layouts: LayoutService;
	items: ItemService;
	limiter: Limiter;
	links: LinkService;
	media: MediaService;
	redirects: RedirectService;
	roles: RoleService;
	searchConnection: SearchConnectionService;
	searchEngines: SearchEngineService;
	searchFocus: SearchFocusService;
	searchPerformance: SearchPerformanceService;
	sendEmail: (email: AppEmail) => Promise<void>;
	seo: SeoService;
	sharedBlocks: SharedBlockService;
	siteSettings: SiteSettingsService;
	uploads: UploadService;
	users: UserService;
	visitors: VisitorService;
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

	checkVisitorOptions(options);

	const maxUploadBytes = readUploadLimit(options.maxUploadSize);

	const { db } = await getConnection(options.databaseUrl);
	await migrateSavedContent(db, options.config);

	const media = createMediaService(
		db,
		options.config,
		options.storage ?? localFiles('media'),
		maxUploadBytes
	);

	const items = createItemService(db, options.config, media);
	const siteSettings = createSiteSettingsService(db);
	const redirects = createRedirectService(db, options.config);

	const searchConnection = createSearchConnectionService(
		db,
		options.searchConsole,
		siteSettings,
		options.origin
	);

	return {
		activity: createActivityService(db),
		appFiles: createAppFileService(db, media, options.secret),
		uploads: createUploadService(db, options.config, media),
		appItems: createAppItemService(db, options.config, media, items),
		auth: createAuthService(db, options),
		dashboard: createDashboardService(db, options.config),
		pageCache: createPageCacheService(db, options.pageCache),
		pages: createPageService(db, options.config, media),
		layouts: createLayoutService(db, options.config),
		items,
		limiter: createLimiter(),
		links: createLinkService(db, options.config),
		media,
		redirects,
		roles: createRoleService(db),
		searchEngines: createSearchEngineService(
			db,
			options.config,
			media,
			siteSettings,
			searchConnection,
			options.origin
		),
		searchConnection,
		searchFocus: createSearchFocusService(db),
		searchPerformance: createSearchPerformanceService(searchConnection, options.origin),
		sendEmail: (email) => sendAppEmail(options.email, email),
		seo: createSeoService(db, options.config, media, redirects, options.origin),
		sharedBlocks: createSharedBlockService(db, options.config),
		siteSettings,
		users: createUserService(db, options),
		visitors: createVisitorService(db, options)
	};
}

export async function closeConnection(url: string): Promise<void> {
	const connection = connections.get(url);
	connections.delete(url);
	await (await connection)?.close();
}
