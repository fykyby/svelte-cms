import { BETTER_AUTH_SECRET, DATABASE_URL, ORIGIN } from '$app/env/private';
import { createCms } from '#lib/server/index.ts';
import config from './cms/config.ts';

export const { handle } = createCms({
	config,
	databaseUrl: DATABASE_URL,
	secret: BETTER_AUTH_SECRET,
	origin: ORIGIN
});
