import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';
import { testDatabaseUrl } from './e2e/database.js';
import { createGoogleKey, googleEndpoint } from './e2e/google.js';
import { adminSession, secret } from './e2e/login.js';
import { SMTP_PORT } from './e2e/mailbox.js';

const origin = 'http://localhost:4173';

/** The server reads the address of a visitor from it, only in these tests. */
const ADDRESS_HEADER = 'x-test-address';
/** Tests with different addresses don't share the limits on attempts, such as to log in. */
const from = (address: string) => ({ extraHTTPHeaders: { [ADDRESS_HEADER]: address } });

export default defineConfig({
	testDir: 'e2e',
	workers: '75%',
	projects: [
		{ name: 'site', testMatch: 'site.e2e.ts' },
		{ name: 'setup', testMatch: 'setup.e2e.ts' },
		// One after the other, as they share the mailbox.
		{ name: 'users', testMatch: 'users.e2e.ts', dependencies: ['setup'], use: from('10.0.0.2') },
		{
			name: 'account',
			testMatch: 'account.e2e.ts',
			dependencies: ['users'],
			use: from('10.0.0.3')
		},
		{
			name: 'actions',
			testMatch: 'actions.e2e.ts',
			dependencies: ['account'],
			use: from('10.0.0.4')
		},
		{
			name: 'visitors',
			testMatch: 'visitors.e2e.ts',
			dependencies: ['actions'],
			use: from('10.0.0.5')
		},
		{
			name: 'two-factor',
			testMatch: 'two-factor.e2e.ts',
			dependencies: ['setup'],
			use: from('10.0.0.6')
		},
		{ name: 'auth', testMatch: 'auth.e2e.ts', dependencies: ['setup'], use: from('10.0.0.7') },
		{
			name: 'language',
			testMatch: 'language.e2e.ts',
			dependencies: ['setup'],
			use: from('10.0.0.8')
		},
		{
			name: 'admin',
			testMatch: [
				'bulk.e2e.ts',
				'collections.e2e.ts',
				'conflicts.e2e.ts',
				'pages.e2e.ts',
				'preview.e2e.ts',
				'editor.e2e.ts',
				'item-paths.e2e.ts',
				'links.e2e.ts',
				'media.e2e.ts',
				'redirects.e2e.ts',
				'rich-text.e2e.ts',
				'shared-blocks.e2e.ts',
				'sorting.e2e.ts',
				'styles.e2e.ts',
				'text-check.e2e.ts'
			],
			// Even those in the same file run at the same time, so each needs its own pages and files.
			fullyParallel: true,
			dependencies: ['setup'],
			use: { storageState: adminSession }
		},
		{
			name: 'last',
			testMatch: ['layouts.e2e.ts', 'pagination.e2e.ts'],
			// They change what the pages in the other tests look like, and fill up the lists.
			dependencies: ['site', 'admin'],
			use: { storageState: adminSession }
		},
		{
			// It changes the whole site, and adds to the lists that the ones before it go through.
			name: 'site settings',
			testMatch: 'site-settings.e2e.ts',
			dependencies: ['last'],
			use: { storageState: adminSession }
		},
		{
			// It moves the page that shows the posts, which the other tests open.
			name: 'collection page',
			testMatch: 'collection-page.e2e.ts',
			dependencies: ['last'],
			use: { storageState: adminSession }
		},
		{
			// It takes the whole site away from visitors, so nothing else can run at the same time.
			name: 'maintenance',
			testMatch: 'maintenance.e2e.ts',
			dependencies: [
				'site settings',
				'collection page',
				'visitors',
				'two-factor',
				'auth',
				'language'
			],
			use: { storageState: adminSession }
		},
		{
			// It counts what the server keeps, which every visit and every change adds to.
			name: 'page cache',
			testMatch: 'page-cache.e2e.ts',
			dependencies: ['maintenance'],
			use: { storageState: adminSession }
		},
		{
			// It hides the whole site from search engines, which the header of every admin page shows.
			name: 'search engines',
			testMatch: [
				'dashboard.e2e.ts',
				'search-engines.e2e.ts',
				'search-performance.e2e.ts',
				'seo.e2e.ts'
			],
			dependencies: ['page cache'],
			use: { storageState: adminSession }
		},
		{
			// It takes parts of the database away, so nothing else can run at the same time.
			name: 'errors',
			testMatch: 'errors.e2e.ts',
			dependencies: ['search engines'],
			use: { storageState: adminSession }
		}
	],
	// Clicks wait until a button stops moving, so animated dialogs would take most of the time.
	use: { baseURL: origin, contextOptions: { reducedMotion: 'reduce' }, ...from('10.0.0.1') },
	webServer: {
		command:
			'bun run build:app && bun scripts/reset-test-database.ts && bun run db:seed && bun run start',
		port: 4173,
		timeout: 120_000,
		env: {
			DATABASE_URL: testDatabaseUrl,
			ORIGIN: origin,
			PORT: '4173',
			ADDRESS_HEADER,
			MEDIA_DIRECTORY: join(tmpdir(), 'svelte-cms-media-test'),
			S3_BUCKET: '',
			SMTP_HOST: '127.0.0.1',
			SMTP_PORT: String(SMTP_PORT),
			SMTP_USER: '',
			GOOGLE_SERVICE_ACCOUNT: createGoogleKey(),
			SEARCH_CONSOLE_PROPERTY: '',
			SEARCH_CONSOLE_ENDPOINT: googleEndpoint,
			EMAIL_FROM: 'CMS <cms@example.test>',
			CONTACT_EMAIL: 'office@example.test',
			BODY_SIZE_LIMIT: '8M',
			BETTER_AUTH_SECRET: secret
		}
	}
});
