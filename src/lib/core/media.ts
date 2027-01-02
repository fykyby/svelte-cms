import * as v from 'valibot';
import { m } from '../paraglide/messages.js';
import { bulkSchema } from './bulk.js';
import { listSchema } from './pagination.js';
import { uploadedFile } from './uploaded-file.js';

/** Where the CMS serves files. Images can also have a public address of their storage. */
export const MEDIA_FILES_PATH = '/_/media';

/**
 * Who can open a file: everyone, everyone who is logged in, or only those who can use the admin panel,
 * and the user it belongs to if a visitor uploaded it.
 */
export const MEDIA_ACCESS = {
	public: m.public_access,
	'logged-in': m.logged_in_access,
	private: m.private_access
};

export type MediaAccess = keyof typeof MEDIA_ACCESS;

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
	 * replaced. Don't add `download` to a link with it: if visitors have to log in first, they would
	 * download the login page.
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
	/** Only for images: whether it says nothing that needs an alt text. */
	decorative: boolean;
	access: MediaAccess;
	/** When it was uploaded. Replacing the file doesn't change it. */
	createdAt: Date;
}

export const mediaIdSchema = v.object({ id: v.pipe(v.string(), v.uuid()) });

export const MEDIA_ORDERS = {
	newest: m.newest_first,
	oldest: m.oldest_first,
	name: m.name_a_to_z,
	'name-desc': m.name_z_to_a,
	largest: m.largest_first,
	smallest: m.smallest_first
};

export type MediaOrder = keyof typeof MEDIA_ORDERS;

/** What the library can be filtered by. `other` is for files that are none of the others. */
export const MEDIA_TYPES = {
	image: m.images,
	video: m.videos,
	audio: m.audio,
	pdf: m.pdfs,
	document: m.documents,
	archive: m.archives,
	other: m.other_files
};

export type MediaType = keyof typeof MEDIA_TYPES;

/**
 * Which files are of a type. By their extension, as the library shows it, and as browsers don't know
 * the type of many files. Images that were converted don't have one.
 */
export const MEDIA_EXTENSIONS: Record<Exclude<MediaType, 'other'>, string[]> = {
	image: ['svg', 'gif', 'bmp', 'ico', 'heic', 'heif', 'jxl', 'psd', 'ai', 'eps'],
	video: ['mp4', 'm4v', 'webm', 'mov', 'avi', 'mkv', 'mpg', 'mpeg', 'ogv', 'wmv'],
	audio: ['mp3', 'm4a', 'wav', 'ogg', 'oga', 'opus', 'flac', 'aac', 'wma', 'aiff'],
	pdf: ['pdf'],
	document: [
		...['doc', 'docx', 'odt', 'rtf', 'txt', 'md', 'pages', 'epub'],
		...['xls', 'xlsx', 'ods', 'csv', 'numbers'],
		...['ppt', 'pptx', 'odp', 'key']
	],
	archive: ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz']
};

export const MEDIA_USAGES = { used: m.used, unused: m.not_used };

/** Only images have an alt text. Those that are only decoration don't need one. */
export const MEDIA_ALTS = {
	empty: m.alt_missing,
	filled: m.alt_filled_in,
	decorative: m.alt_not_needed
};

const keysOf = <T extends string>(labels: Record<T, () => string>) => Object.keys(labels) as T[];

const accessSchema = v.picklist(keysOf(MEDIA_ACCESS));

const mediaViewSchema = v.object({
	order: v.optional(v.picklist(keysOf(MEDIA_ORDERS)), 'newest'),
	type: v.optional(v.picklist(keysOf(MEDIA_TYPES))),
	usage: v.optional(v.picklist(keysOf(MEDIA_USAGES))),
	access: v.optional(accessSchema),
	alt: v.optional(v.picklist(keysOf(MEDIA_ALTS)))
});

/** How the library is sorted and filtered. */
export type MediaView = v.InferOutput<typeof mediaViewSchema>;

/** Starts with what was just uploaded. */
export const DEFAULT_MEDIA_VIEW: MediaView = { order: 'newest' };

export const listMediaSchema = v.object({
	imagesOnly: v.boolean(),
	/** Leaves out private files, which can't be used in anything that visitors see. */
	usableOnly: v.optional(v.boolean(), false),
	...mediaViewSchema.entries,
	...v.omit(listSchema, ['sort']).entries
});

export type ListMediaQuery = v.InferOutput<typeof listMediaSchema>;

export const uploadMediaSchema = v.object({
	/** The id of the file that this one takes the place of. */
	replaces: v.optional(mediaIdSchema.entries.id),
	/** Ignored for a replacement, which visitors can open if they could open the old file. */
	access: v.optional(accessSchema, 'public'),
	/** How large it can be depends on the app, so the media service checks that. */
	file: v.pipe(uploadedFile(), v.minSize(1, m.this_file_is_empty))
});

export const updateMediaSchema = v.object({
	...mediaIdSchema.entries,
	name: v.pipe(
		v.string(),
		v.trim(),
		v.nonEmpty(m.enter_a_name_for_it),
		v.maxLength(200, m.use_a_shorter_name)
	),
	/** Only images have it. */
	alt: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(500, m.use_at_most_500_characters)), ''),
	/** Missing in a form while its switch is off. */
	decorative: v.optional(v.boolean(), false),
	/** Stays as it is without it. */
	access: v.optional(accessSchema)
});

/** Who can open several files. */
export const setMediaAccessSchema = v.object({ ...bulkSchema.entries, access: accessSchema });

/** The alt texts of several images. */
export const saveAltsSchema = v.object({
	/** JSON, as a form field is text. */
	changes: v.pipe(
		v.string(),
		v.parseJson(),
		v.array(v.omit(updateMediaSchema, ['name', 'access'])),
		v.minLength(1, m.change_something_first),
		v.maxLength(1000, m.change_fewer_at_once)
	)
});

export function describeUploadLimit(bytes: number): string {
	return m.use_a_file_of_up_to({ bytes: formatBytes(bytes) });
}

export function formatBytes(bytes: number): string {
	if (!bytes) return '0 KB';
	if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
	return `${Number((bytes / 1024 / 1024).toFixed(1))} MB`;
}

/** The address of the largest size of an image, to open it by itself. */
export function getLargestUrl({ src, srcset }: Pick<CmsImage, 'src' | 'srcset'>): string {
	return srcset.split(', ').at(-1)?.split(' ')[0] || src;
}

/** The image of a shared link. Larger ones aren't shown any larger, and other shapes are cut off. */
export const SHARE_IMAGE = { width: 1200, height: 630, name: 'share.jpg' } as const;

/**
 * The image to show for a shared link: a JPEG, as not every app can show WebP. It is made when it is
 * first asked for. Only public images have one. An image from elsewhere stays as it is.
 */
export function getShareUrl({ src }: Pick<CmsImage, 'src'>): string {
	const folder = /\/([\da-f-]{36})\/\d+\.webp$/.exec(src)?.[1];
	return folder ? `${MEDIA_FILES_PATH}/public/${folder}/${SHARE_IMAGE.name}` : src;
}

/** Such as `pdf`. Empty if the file has none. */
export function getExtension({ url }: Pick<CmsFile, 'url'>): string {
	return /\.([^./]+)$/.exec(url)?.[1] ?? '';
}
