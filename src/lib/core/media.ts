import * as v from 'valibot';
import { listSchema } from './pagination.js';
import { ADMIN_PATH } from './paths.js';

/** Where the CMS serves files. Images can also have a public address of their storage. */
export const MEDIA_FILES_PATH = '/_/media';
export const MEDIA_PATH = `${ADMIN_PATH}/media`;

/**
 * What is converted to WebP. Everything else is a file to download: SVGs can contain scripts, and
 * GIFs would lose their animation.
 */
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/tiff'];

/** An image as blocks get it. The names match the attributes of `<img>`. */
export interface CmsImage {
	src: string;
	srcset: string;
	width: number;
	height: number;
	alt: string;
}

/** A file as blocks get it. */
export interface CmsFile {
	/**
	 * Downloads the file. For an image, this is its largest size. It stays the same when the file is
	 * replaced.
	 */
	url: string;
	/** As set in the media library. */
	name: string;
	/** Such as `application/pdf`. */
	type: string;
	/** In bytes. For an image, all sizes together. */
	size: number;
	/** Only for images. */
	image?: CmsImage;
}

/** A file in the media library. */
export interface MediaItem extends CmsFile {
	id: string;
}

/** Where a file is used, drafts included. */
export interface MediaUsage {
	pages: string[];
	layouts: string[];
	/** Their names. Pages only save the id of a shared block, so they aren't listed for it. */
	sharedBlocks: string[];
	/** Items of collections, such as `Post “Hello”`. */
	items: string[];
}

export const mediaIdSchema = v.object({ id: v.pipe(v.string(), v.uuid()) });

export const listMediaSchema = v.object({
	imagesOnly: v.boolean(),
	...listSchema.entries
});

export const uploadMediaSchema = v.object({
	/** The id of the file that this one takes the place of. */
	replaces: v.optional(mediaIdSchema.entries.id),
	/** How large it can be depends on the app, so the media service checks that. */
	file: v.pipe(v.file('Choose a file'), v.minSize(1, 'This file is empty'))
});

export const updateMediaSchema = v.object({
	...mediaIdSchema.entries,
	name: v.pipe(
		v.string(),
		v.trim(),
		v.nonEmpty('Enter a name'),
		v.maxLength(200, 'Use a shorter name')
	),
	/** Only images have it. */
	alt: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(500, 'Use at most 500 characters')), '')
});

export function describeUploadLimit(bytes: number): string {
	return `Use a file of up to ${formatBytes(bytes)}`;
}

export function formatBytes(bytes: number): string {
	if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
	return `${Number((bytes / 1024 / 1024).toFixed(1))} MB`;
}

/** Such as `pdf`. Empty if the file has none. */
export function getExtension({ url }: Pick<CmsFile, 'url'>): string {
	return /\.([^./]+)$/.exec(url)?.[1] ?? '';
}
