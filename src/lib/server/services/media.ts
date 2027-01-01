import { and, asc, desc, eq, inArray, isNotNull, not, sql, type SQL } from 'drizzle-orm';
import type { CmsConfig } from '../../core/config.js';
import { ContentError } from '../../core/content.js';
import {
	describeUploadLimit,
	IMAGE_TYPES,
	MEDIA_EXTENSIONS,
	MEDIA_FILES_PATH,
	SHARE_IMAGE,
	type CmsFile,
	type CmsImage,
	type ListMediaQuery,
	type MediaItem,
	type MediaType,
	type MediaView
} from '../../core/media.js';
import type { Paginated } from '../../core/pagination.js';
import { SITE_ICONS, type SiteIcon } from '../../core/site-icons.js';
import type { Usage } from '../../core/usage.js';
import { VISITOR_ROLE, type SiteUser } from '../../core/users.js';
import type { Database } from '../db/index.js';
import { media, siteSettings } from '../db/schema.js';
import { convertIcon, convertImage, convertShareImage } from '../media/convert.js';
import { toAttachment, toContentType, toKeyName } from '../media/names.js';
import { paginate } from '../pagination.js';
import { contains } from '../search.js';
import type { FileHeaders, MediaStorage } from '../media/storage.js';
import { findUsage, isMentioned } from './usage.js';

export type MediaService = ReturnType<typeof createMediaService>;

type MediaRow = typeof media.$inferSelect;

type Upload = Pick<File, 'name' | 'type' | 'size' | 'arrayBuffer'>;

/** What an upload becomes: its files, and what the database says about them. */
interface Prepared {
	files: { key: string; file: Uint8Array<ArrayBuffer> }[];
	headers: FileHeaders;
	values: Omit<
		MediaRow,
		'id' | 'alt' | 'decorative' | 'upload' | 'private' | 'owner' | 'createdAt'
	>;
}

/** A file to send to the browser. */
export interface ServedFile extends FileHeaders {
	body: ReadableStream;
	size?: number;
	/** Whether the address always has this same file. */
	immutable: boolean;
	/** Whether it was only sent because of who asked. */
	private?: boolean;
}

const WEBP = 'image/webp';
const PNG = 'image/png';
const JPEG = 'image/jpeg';
const IMAGE_KEY = /\/\d+\.webp$/;
const ICON_KEY = /^([^/]+)\/icon-(\d+)\.png$/;

const SHARE_SUFFIX = `/${SHARE_IMAGE.name}`;

/** Browsers without `srcset` get the largest size up to this width. */
const FALLBACK_WIDTH = 1280;

/** What visitors uploaded isn't. */
const isInLibrary = eq(media.upload, false);

const lowerName = sql`lower(${media.name})`;

/** Without the dot. Empty for converted images, and files that have none. */
const extension = sql`coalesce(lower(substring(${media.keyName} from '[.]([^.]+)$')), '')`;

function isOfType(type: MediaType): SQL {
	const isImage = isNotNull(media.widths);
	if (type === 'other') {
		return sql`not (${isImage} or ${inArray(extension, Object.values(MEDIA_EXTENSIONS).flat())})`;
	}
	const hasExtension = inArray(extension, MEDIA_EXTENSIONS[type]);
	return type === 'image' ? sql`(${isImage} or ${hasExtension})` : hasExtension;
}

function matchFilters({ type, usage, alt }: Omit<MediaView, 'order'>): (SQL | undefined)[] {
	const isUsed = isMentioned(media.id);
	return [
		type && isOfType(type),
		usage && (usage === 'used' ? isUsed : sql`not ${isUsed}`),
		alt && isNotNull(media.widths),
		alt && (alt === 'filled' ? sql`${media.alt} <> ''` : sql`${media.alt} = ''`),
		alt && alt !== 'filled' ? eq(media.decorative, alt === 'decorative') : undefined
	];
}

export function createMediaService(
	db: Database,
	config: CmsConfig,
	storage: MediaStorage,
	maxUploadBytes: number
) {
	/** Checked before the file is read into memory. */
	function checkSize({ size }: Upload) {
		if (size > maxUploadBytes) throw new ContentError(describeUploadLimit(maxUploadBytes));
	}

	return {
		/** The largest file that can be uploaded. */
		maxUploadBytes,

		/**
		 * Adds a file to the library. Images are converted, and their original isn't kept. Other files are
		 * saved as they are.
		 */
		async upload(upload: Upload): Promise<string> {
			checkSize(upload);
			const id = crypto.randomUUID();
			await store(await prepare(upload), async (values) => {
				await db.insert(media).values({ id, ...values });
			});
			return id;
		},

		/** Keeps a file from a visitor, apart from the library. Always as it is, images included. */
		async receive(
			upload: Upload,
			{ private: isPrivate, owner }: { private: boolean; owner?: string }
		): Promise<string> {
			checkSize(upload);
			const id = crypto.randomUUID();
			await store(await prepareFile(upload), async (values) => {
				await db.insert(media).values({ id, ...values, upload: true, private: isPrivate, owner });
			});
			return id;
		},

		/** Puts another file in the place of one, everywhere it is used. Its links keep working. */
		async replace(id: string, upload: Upload): Promise<string> {
			checkSize(upload);
			const [old] = await db
				.select()
				.from(media)
				.where(and(eq(media.id, id), isInLibrary));
			if (!old) throw new ContentError('This file no longer exists');
			if (old.widths && !isImage(upload)) {
				// Blocks that show it would have no image anymore.
				throw new ContentError('Replace it with a JPEG, PNG, WebP, AVIF or TIFF image');
			}

			await store(await prepare(upload), async (values) => {
				// A name that was chosen in the library stays. That of the old file doesn't.
				const name = old.name === old.fileName ? values.name : old.name;
				const updated = await db
					.update(media)
					.set({ ...values, name })
					.where(and(eq(media.id, id), eq(media.folder, old.folder)))
					.returning({ id: media.id });
				if (!updated.length) {
					throw new ContentError('Someone else just changed this file. Try again');
				}
			});
			await deleteFiles([...listKeys(old), ...listDerivedKeys(old)]);
			return id;
		},

		/** The files that pass all filters, and whose name or alt text contains the search. */
		async list({
			search,
			imagesOnly,
			page,
			order,
			...filters
		}: ListMediaQuery): Promise<Paginated<MediaItem>> {
			const filter = and(
				isInLibrary,
				contains(search, media.name, media.alt),
				imagesOnly ? isNotNull(media.widths) : undefined,
				...matchFilters(filters)
			);

			return paginate(page, db.$count(media, filter), async ({ limit, offset }) => {
				const rows = await db
					.select()
					.from(media)
					.where(filter)
					.orderBy(
						...{
							newest: [desc(media.createdAt)],
							oldest: [asc(media.createdAt)],
							name: [asc(lowerName)],
							'name-desc': [desc(lowerName)],
							largest: [desc(media.size)],
							smallest: [asc(media.size)]
						}[order],
						// The id keeps files with equal values from moving between pages.
						order === 'oldest' ? asc(media.id) : desc(media.id)
					)
					.limit(limit)
					.offset(offset);
				return rows.map(toItem);
			});
		},

		async get(id: string): Promise<MediaItem | undefined> {
			const [row] = await db.select().from(media).where(eq(media.id, id));
			return row && toItem(row);
		},

		/** Files by their id. Those that were deleted are missing. */
		async getFiles(ids: string[]): Promise<Map<string, CmsFile>> {
			if (!ids.length) return new Map();
			const rows = await db.select().from(media).where(inArray(media.id, ids));
			return new Map(rows.map((row) => [row.id, toFile(row)]));
		},

		/** The names of those images that need an alt text, by their id. */
		async findWithoutAlt(ids: string[]): Promise<Map<string, string>> {
			if (!ids.length) return new Map();
			const rows = await db
				.select({ id: media.id, name: media.name })
				.from(media)
				.where(and(inArray(media.id, ids), ...matchFilters({ alt: 'empty' })));
			return new Map(rows.map(({ id, name }) => [id, name]));
		},

		/** An image that is only decoration has no alt text, so that screen readers skip it. */
		async update(
			id: string,
			{ name, alt, decorative = false }: { name: string; alt: string; decorative?: boolean }
		): Promise<void> {
			const updated = await db
				.update(media)
				.set({ name, alt: decorative ? '' : alt, decorative })
				.where(and(eq(media.id, id), isInLibrary))
				.returning({ id: media.id });
			if (!updated.length) throw new ContentError('This file no longer exists');
		},

		/** Changes only the alt text. An image that is only decoration has none. */
		async setAlt(id: string, alt: string, decorative: boolean): Promise<void> {
			await db
				.update(media)
				.set({ alt: decorative ? '' : alt, decorative })
				.where(eq(media.id, id));
		},

		/** Where a file is used. */
		findUsage: (id: string): Promise<Usage> => findUsage(db, config, [id]),

		/** Removes a file from the library and the storage. Blocks that use it are shown without it. */
		async delete(id: string): Promise<void> {
			const [row] = await db
				.delete(media)
				.where(and(eq(media.id, id), isInLibrary))
				.returning();
			if (row) await deleteFiles([...listKeys(row), ...listDerivedKeys(row)]);
		},

		/** Removes files from visitors, or with `unused` only those that nothing has anymore. */
		async deleteUploads(ids: string[], { unused = false } = {}): Promise<void> {
			if (!ids.length) return;
			const rows = await db
				.delete(media)
				.where(
					and(
						inArray(media.id, ids),
						eq(media.upload, true),
						unused ? not(isMentioned(media.id)) : undefined
					)
				)
				.returning();
			await deleteFiles(rows.flatMap(listKeys));
		},

		/** The icons made from the favicon. Empty if none is chosen. */
		async getSiteIcons(): Promise<SiteIcon[]> {
			const [favicon] = await db
				.select({ folder: media.folder })
				.from(siteSettings)
				.innerJoin(media, eq(media.id, siteSettings.favicon));
			if (!favicon) return [];
			// Not at the public address of the storage, as they are only made once someone asks for them.
			return SITE_ICONS.map(({ rel, size }) => ({
				rel,
				sizes: `${size}x${size}`,
				href: `${MEDIA_FILES_PATH}/${iconKey(favicon.folder, size)}`
			}));
		},

		/**
		 * What the CMS serves at a path: a size of an image, one made from it, or the download of a file.
		 * `findUser` says who asks, for a private file. Others don't find out that there is one.
		 */
		async read(
			path: string,
			findUser?: () => Promise<Pick<SiteUser, 'id' | 'role'> | undefined>
		): Promise<ServedFile | { redirect: string } | undefined> {
			// The path says enough about images, which pages can have many of.
			if (IMAGE_KEY.test(path)) {
				const body = await storage.get(path);
				return body && { body, contentType: WEBP, immutable: true };
			}

			const [, folder, size] = ICON_KEY.exec(path) ?? [];
			if (folder && size) {
				const body = (await storage.get(path)) ?? (await makeIcon(folder, Number(size)));
				return body && { body, contentType: PNG, immutable: true };
			}

			if (path.endsWith(SHARE_SUFFIX)) {
				const folder = path.slice(0, -SHARE_SUFFIX.length);
				const body = (await storage.get(path)) ?? (await makeShareImage(folder));
				return body && { body, contentType: JPEG, immutable: true };
			}

			// The name is only there to be read, so that links also work once the file is replaced.
			const [id = ''] = path.split('/');
			const [row] = await db.select().from(media).where(eq(media.id, id));
			if (!row || (row.private && !canOpen(row, await findUser?.()))) return;

			const key = largestKey(row);
			// Images are stored without the header that makes them a download.
			const address = row.widths || row.private ? undefined : storage.publicUrl?.(key);
			if (address) return { redirect: address };

			const body = await storage.get(key);
			return (
				body && {
					body,
					size: row.widths ? undefined : row.size,
					...downloadHeaders(row.type, downloadName(row)),
					immutable: false,
					private: row.private
				}
			);
		}
	};

	/**
	 * Makes an icon the first time it is asked for, and keeps it next to the image. Only for the
	 * favicon and the sizes that pages link to, as anyone can ask.
	 */
	async function makeIcon(folder: string, size: number): Promise<ReadableStream | undefined> {
		const kind = SITE_ICONS.find((icon) => icon.size === size);
		if (!kind) return;
		const [row] = await db
			.select({ image: media })
			.from(siteSettings)
			.innerJoin(media, eq(media.id, siteSettings.favicon))
			.where(eq(media.folder, folder));
		const source = row && (await readLargest(row.image));
		if (!source) return;

		// iOS shows transparent parts in black.
		const icon = await convertIcon(source, { size, opaque: kind.rel === 'apple-touch-icon' });
		await storage.put(iconKey(folder, size), icon, { contentType: PNG });
		return new Blob([icon]).stream();
	}

	/**
	 * Makes the image for shared links the first time it is asked for, and keeps it next to the image.
	 * Anyone can ask, but each image only has one.
	 */
	async function makeShareImage(folder: string): Promise<ReadableStream | undefined> {
		const [row] = await db
			.select()
			.from(media)
			.where(and(eq(media.folder, folder), isNotNull(media.widths)));
		const source = row && (await readLargest(row));
		if (!source) return;

		const image = await convertShareImage(source);
		await storage.put(shareKey(folder), image, { contentType: JPEG });
		return new Blob([image]).stream();
	}

	async function readLargest(row: MediaRow): Promise<Uint8Array | undefined> {
		const file = await storage.get(largestKey(row));
		return file && new Uint8Array(await new Response(file).arrayBuffer());
	}

	/** Saves the files, then the row that leads to them. */
	async function store(
		{ files, headers, values }: Prepared,
		save: (values: Prepared['values']) => Promise<void>
	): Promise<void> {
		try {
			await Promise.all(files.map(({ key, file }) => storage.put(key, file, headers)));
			await save(values);
		} catch (error) {
			// Nothing would lead to these files anymore.
			await deleteFiles(files.map(({ key }) => key));
			throw error;
		}
	}

	/** Files that are left behind only take up space, so failing here doesn't fail the rest. */
	async function deleteFiles(keys: string[]): Promise<void> {
		try {
			await storage.delete(keys);
		} catch (error) {
			console.error('CMS: these files could not be deleted from the storage', keys, error);
		}
	}

	function toImageUrl(key: string): string {
		return storage.publicUrl?.(key) ?? `${MEDIA_FILES_PATH}/${key}`;
	}

	function toImage({ folder, widths, width, height, alt }: MediaRow): CmsImage | undefined {
		if (!widths || !width || !height) return;
		const fallback = widths.findLast((size) => size <= FALLBACK_WIDTH) ?? width;

		return {
			src: toImageUrl(imageKey(folder, fallback)),
			srcset: widths.map((size) => `${toImageUrl(imageKey(folder, size))} ${size}w`).join(', '),
			width,
			height,
			alt
		};
	}

	function toFile(row: MediaRow): CmsFile {
		const { id, name, type, size } = row;
		const url = `${MEDIA_FILES_PATH}/${id}/${toKeyName(downloadName(row))}`;
		return { url, name, type, size, image: toImage(row) };
	}

	function toItem(row: MediaRow): MediaItem {
		const { id, decorative, createdAt } = row;
		return { id, decorative, createdAt, ...toFile(row) };
	}
}

function isImage({ type }: Upload): boolean {
	return IMAGE_TYPES.includes(type);
}

function prepare(upload: Upload): Promise<Prepared> {
	return isImage(upload) ? prepareImage(upload) : prepareFile(upload);
}

/** Visitors only get their own files. */
const canOpen = (
	{ owner }: Pick<MediaRow, 'owner'>,
	user: Pick<SiteUser, 'id' | 'role'> | undefined
): boolean => !!user && (user.role !== VISITOR_ROLE || user.id === owner);

async function readBytes(upload: Upload) {
	return new Uint8Array(await upload.arrayBuffer());
}

async function prepareImage(upload: Upload): Promise<Prepared> {
	const { name } = upload;
	const { width, height, sizes } = await convertImage(await readBytes(upload));
	const folder = crypto.randomUUID();

	return {
		files: sizes.map((size) => ({ key: imageKey(folder, size.width), file: size.file })),
		headers: { contentType: WEBP },
		values: {
			folder,
			name: name.replace(/\.[^.]+$/, '').slice(0, 200) || 'Image',
			type: WEBP,
			width,
			height,
			widths: sizes.map((size) => size.width),
			keyName: null,
			fileName: null,
			size: sizes.reduce((total, { file }) => total + file.byteLength, 0)
		}
	};
}

async function prepareFile(upload: Upload): Promise<Prepared> {
	const { name, type } = upload;
	const bytes = await readBytes(upload);
	const folder = crypto.randomUUID();
	const keyName = toKeyName(name);
	const contentType = toContentType(type);
	const fileName = name.slice(0, 200) || 'File';

	return {
		files: [{ key: `${folder}/${keyName}`, file: bytes }],
		headers: downloadHeaders(contentType, fileName),
		values: {
			folder,
			name: fileName,
			type: contentType,
			width: null,
			height: null,
			widths: null,
			keyName,
			fileName,
			size: bytes.byteLength
		}
	};
}

function imageKey(folder: string, width: number): string {
	return `${folder}/${width}.webp`;
}

function iconKey(folder: string, size: number): string {
	return `${folder}/icon-${size}.png`;
}

const shareKey = (folder: string) => folder + SHARE_SUFFIX;

/** What may have been made from an image: the icons if it is or was the favicon, and the one for shared links. */
function listDerivedKeys({ folder, widths }: MediaRow): string[] {
	return widths ? [...SITE_ICONS.map(({ size }) => iconKey(folder, size)), shareKey(folder)] : [];
}

/** The keys of a file, or of all sizes of an image from small to large. */
function listKeys({ folder, widths, keyName }: MediaRow): string[] {
	return widths?.map((width) => imageKey(folder, width)) ?? [`${folder}/${keyName}`];
}

function largestKey(row: MediaRow): string {
	return listKeys(row).at(-1) ?? '';
}

/** Images don't keep the name of their file, as it is another file by now. */
function downloadName({ name, fileName }: MediaRow): string {
	return fileName ?? `${name}.webp`;
}

/** Always a download: a file could contain scripts, which would run as part of the site. */
function downloadHeaders(contentType: string, fileName: string): FileHeaders {
	return { contentType, contentDisposition: toAttachment(fileName) };
}
