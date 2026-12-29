import { existsSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');

// The tests replace content, so they use a database of their own next to the development one.
const database = new URL(process.env.DATABASE_URL ?? 'postgres://localhost:5432/svelte_cms');
if (!database.pathname.endsWith('_test')) database.pathname += '_test';

export const testDatabaseUrl = database.href;
