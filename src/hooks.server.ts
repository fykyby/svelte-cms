import { DATABASE_URL } from '$app/env/private';
import { createCms } from '#lib/server/index.ts';
import config from './cms/config.ts';

export const { handle } = createCms({ config, databaseUrl: DATABASE_URL });
