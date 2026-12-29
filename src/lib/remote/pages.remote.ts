import { error } from '@sveltejs/kit';
import * as v from 'valibot';
import { query } from '$app/server';
import { getServices } from '../server/context.js';

/** The live page at a path. Public: it must never return drafts. */
export const getPage = query(v.pipe(v.string(), v.maxLength(2048)), async (path) => {
	const { pages } = await getServices();
	const page = await pages.getPublished(path);

	if (!page) error(404, 'Page not found');
	return page;
});
