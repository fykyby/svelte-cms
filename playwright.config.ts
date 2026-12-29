import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';
import { testDatabaseUrl } from './e2e/database.js';

const origin = 'http://localhost:4173';

export default defineConfig({
	testDir: 'e2e',
	projects: [
		{ name: 'site', testMatch: 'site.e2e.ts' },
		{ name: 'auth', testMatch: 'auth.e2e.ts' },
		{
			name: 'admin',
			testMatch: [
				'pages.e2e.ts',
				'editor.e2e.ts',
				'media.e2e.ts',
				'redirects.e2e.ts',
				'styles.e2e.ts'
			],
			// The login tests create the admin and save their session.
			dependencies: ['auth'],
			use: { storageState: 'test-results/admin-session.json' }
		},
		{
			name: 'last',
			testMatch: ['layouts.e2e.ts', 'pagination.e2e.ts'],
			// They change what the pages in the other tests look like, and fill up the lists.
			dependencies: ['site', 'admin'],
			use: { storageState: 'test-results/admin-session.json' }
		}
	],
	use: { baseURL: origin },
	webServer: {
		command:
			'npm run build && node scripts/reset-test-database.ts && npm run db:seed && npm run preview',
		port: 4173,
		timeout: 120_000,
		env: {
			DATABASE_URL: testDatabaseUrl,
			ORIGIN: origin,
			MEDIA_DIRECTORY: join(tmpdir(), 'svelte-cms-media-test'),
			S3_BUCKET: '',
			BODY_SIZE_LIMIT: '101M',
			MAX_UPLOAD_SIZE: '8M',
			BETTER_AUTH_SECRET: 'only-for-tests-and-long-enough-to-be-accepted'
		}
	}
});
