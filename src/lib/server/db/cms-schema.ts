import { pgSchema } from 'drizzle-orm/pg-core';

/** The CMS keeps its tables in their own Postgres schema, apart from anything else in the database. */
export const cmsSchema = pgSchema('cms');
