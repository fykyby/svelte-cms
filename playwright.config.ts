import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

if (existsSync('.env')) process.loadEnvFile('.env');

// The tests replace content, so they use a database of their own next to the development one.
const database = new URL(process.env.DATABASE_URL ?? 'postgres://localhost:5432/svelte_cms');
if (!database.pathname.endsWith('_test')) database.pathname += '_test';

const origin = 'http://localhost:4173';

export default defineConfig({
	testDir: 'e2e',
	testMatch: '**/*.e2e.ts',
	use: { baseURL: origin },
	webServer: {
		command:
			'npm run build && node scripts/reset-test-database.ts && npm run db:seed && npm run preview',
		port: 4173,
		timeout: 120_000,
		env: {
			DATABASE_URL: database.href,
			ORIGIN: origin,
			BETTER_AUTH_SECRET: 'only-for-tests-and-long-enough-to-be-accepted'
		}
	}
});
