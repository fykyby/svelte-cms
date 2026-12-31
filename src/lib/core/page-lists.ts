import * as v from 'valibot';
import { statusSchema } from './item-lists.js';
import { listSchema, readListQuery, writeListQuery, type ListQuery } from './pagination.js';

const nameSchema = v.pipe(v.string(), v.nonEmpty(), v.maxLength(200));

const indexSchema = v.picklist(['yes', 'no']);

/** What the admin's list of pages can be filtered by. All of it looks at the drafts. */
const filterSchemas = {
	status: v.optional(statusSchema),
	/** The name of a layout. One that isn't in the config has no effect. */
	layout: v.optional(nameSchema),
	/** The name of a block that is on the page, also as a shared one. Unknown ones have no effect. */
	block: v.optional(nameSchema),
	/** Whether search engines can list the page. */
	index: v.optional(indexSchema)
};

export const listPagesSchema = v.object({
	...listSchema.entries,
	...filterSchemas,
	/** Leaves out the pages that show the items of a collection. */
	singleOnly: v.optional(v.boolean(), false)
});

export type ListPagesQuery = v.InferInput<typeof listPagesSchema>;

/** Which pages the admin shows, from an address like `?search=about&status=draft&block=hero`. */
export type PageListQuery = Omit<ListPagesQuery, 'singleOnly'>;
export type PageFilters = Pick<PageListQuery, keyof typeof filterSchemas>;

export function readPageListQuery(url: {
	searchParams: Pick<URLSearchParams, 'get'>;
}): PageListQuery {
	const status = url.searchParams.get('status');
	const layout = url.searchParams.get('layout');
	const block = url.searchParams.get('block');
	const index = url.searchParams.get('index');
	return {
		...readListQuery(url),
		...(v.is(statusSchema, status) ? { status } : {}),
		...(v.is(nameSchema, layout) ? { layout } : {}),
		...(v.is(nameSchema, block) ? { block } : {}),
		...(v.is(indexSchema, index) ? { index } : {})
	};
}

/** The opposite: what goes after the path in an address. */
export function writePageListQuery({
	status,
	layout,
	block,
	index,
	...list
}: ListQuery & PageFilters): string {
	const params = [
		writeListQuery(list).slice(1),
		status ? `status=${status}` : '',
		layout ? `layout=${encodeURIComponent(layout)}` : '',
		block ? `block=${encodeURIComponent(block)}` : '',
		index ? `index=${index}` : ''
	].filter(Boolean);
	return params.length ? `?${params.join('&')}` : '';
}
