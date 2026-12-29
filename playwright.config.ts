import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

if (existsSync('.env')) process.loadEnvFile('.env');

// The tests replace content, so they use a database of their own next to the development one.
const database = new URL(process.env.DATABASE_URL ?? 'postgres://localhost:5432/svelte_cms');
if (!database.pathname.endsWith('_test')) database.pathname += '_test';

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
			name: 'layouts',
			testMatch: 'layouts.e2e.ts',
			// They change what the pages in the other tests look like.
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
			DATABASE_URL: database.href,
			ORIGIN: origin,
			MEDIA_DIRECTORY: join(tmpdir(), 'svelte-cms-media-test'),
			S3_BUCKET: '',
			BODY_SIZE_LIMIT: '101M',
			BETTER_AUTH_SECRET: 'only-for-tests-and-long-enough-to-be-accepted'
		}
	}
});
