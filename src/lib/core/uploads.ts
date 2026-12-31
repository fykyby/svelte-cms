import * as v from 'valibot';
import { MEDIA_USAGES } from './media.js';
import { listSchema, readListQuery, writeListQuery } from './pagination.js';
import { UPLOADS_PATH } from './paths.js';

/** A file that a visitor uploaded, in the admin panel's list of them. */
export interface UploadSummary {
	id: string;
	name: string;
	/** Downloads the file. */
	url: string;
	/** In bytes. */
	size: number;
	/** Whether everyone can download it, instead of only its owner and editors. */
	isPublic: boolean;
	createdAt: Date;
	/** The user it belongs to, if the app's code gave it one. */
	owner: { name: string; email: string } | null;
	/** The items that have it, drafts included. */
	items: UploadHolder[];
}

export interface UploadHolder {
	id: string;
	collection: string;
	title: string;
}

const usageSchema = v.picklist(Object.keys(MEDIA_USAGES) as (keyof typeof MEDIA_USAGES)[]);

export const listUploadsSchema = v.object({
	...listSchema.entries,
	usage: v.optional(usageSchema)
});

/** Which uploads the admin shows, from an address like `?search=ada&usage=unused`. */
export type UploadListQuery = v.InferOutput<typeof listUploadsSchema>;

export function readUploadListQuery(url: {
	searchParams: Pick<URLSearchParams, 'get'>;
}): UploadListQuery {
	const usage = url.searchParams.get('usage');
	return { ...readListQuery(url), ...(v.is(usageSchema, usage) ? { usage } : {}) };
}

/** The opposite: what goes after the path in an address. */
export function writeUploadListQuery({ usage, ...list }: UploadListQuery): string {
	const params = [writeListQuery(list).slice(1), usage ? `usage=${usage}` : ''].filter(Boolean);
	return params.length ? `?${params.join('&')}` : '';
}

/** The list of uploads, opened at a search. */
export const uploadListPath = (search: string): string =>
	UPLOADS_PATH + writeUploadListQuery({ search, page: 1 });
