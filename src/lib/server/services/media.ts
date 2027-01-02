import { and, asc, desc, eq, inArray, isNotNull, ne, not, sql, type SQL } from 'drizzle-orm';
import { m } from '../../paraglide/messages.js';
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
	type MediaAccess,
	type MediaItem,
	type MediaType,
	type MediaView
} from '../../core/media.js';
import type { Paginated } from '../../core/pagination.js';
import { SITE_ICONS, type SiteIcon } from '../../core/site-icons.js';
import { describeUsage, type Usage } from '../../core/usage.js';
import { VISITOR_ROLE, type SiteUser } from '../../core/users.js';
import { can, canUseItems } from '../../core/permissions.js';
import type { Database } from '../db/index.js';
import { media, siteSettings } from '../db/schema.js';
import { convertIcon, convertImage, convertShareImage } from '../media/convert.js';
import { toAttachment, toContentType, toKeyName } from '../media/names.js';
import { paginate } from '../pagination.js';
import { contains } from '../search.js';
import { isPrivateKey, type FileHeaders, type MediaStorage } from '../media/storage.js';
import { findHolders, findUsage, isMentioned, type IsVisible } from './usage.js';

export type MediaService = ReturnType<typeof createMediaService>;

type MediaRow = typeof media.$inferSelect;

type Upload = Pick<File, 'name' | 'type' | 'size' | 'arrayBuffer'>;

/** What an upload becomes: its files, and what the database says about them. */
interface Prepared {
	files: { name: string; file: Uint8Array<ArrayBuffer> }[];
	headers: FileHeaders;
	values: Omit<MediaRow, 'id' | 'alt' | 'decorative' | 'upload' | 'access' | 'owner' | 'createdAt'>;
}

/** Where the files of a row are. */
type Place = Pick<MediaRow, 'access' | 'folder'>;

/** A file to send to the browser. */
export interface ServedFile extends FileHeaders {
	body: ReadableStream;
	size?: number;
	/** Whether the address always has this same file. */
	immutable: boolean;
	/** Whether it was only sent because of who asked. */
	private?: boolean;
}

/** What the CMS answers at the address of a file: the file, where it is, or that someone has to log in. */
export type FoundFile = ServedFile | { redirect: string } | { loginRequired: true };

const WEBP = 'image/webp';
const PNG = 'image/png';
const JPEG = 'image/jpeg';
/** The address of an image is its key. Downloads have the id of the file instead. */
const STORED_KEY = /^(?:public|private)\/([^/]+)\/([^/]+)$/;
const IMAGE_NAME = /^\d+\.webp$/;
const ICON_NAME = /^icon-(\d+)\.png$/;

/** Browsers without `srcset` get the largest size up to this width. */
const FALLBACK_WIDTH = 1280;

/** What visitors uploaded isn't. */
const isInLibrary = eq(media.upload, false);

/**
 * What can be part of something that visitors see. What they uploaded themselves can: only its owner can
 * open it.
 */
const isUsable = sql`(${media.upload} or ${ne(media.access, 'private')})`;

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

function matchFilters({ type, usage, access, alt }: Omit<MediaView, 'order'>): (SQL | undefined)[] {
	const isUsed = isMentioned(media.id);
	return [
		type && isOfType(type),
		usage && (usage === 'used' ? isUsed : sql`not ${isUsed}`),
		access && eq(media.access, access),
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
		async upload(upload: Upload, access: MediaAccess = 'public'): Promise<string> {
			checkSize(upload);
			checkAccess(access, isImage(upload));
			const id = crypto.randomUUID();
			await store(await prepare(upload), access, async (values) => {
				await db.insert(media).values({ id, ...values, access });
			});
			return id;
		},

		/** Keeps a file from a visitor, apart from the library. Always as it is, images included. */
		async receive(
			upload: Upload,
			{ access, owner }: { access: MediaAccess; owner?: string }
		): Promise<string> {
			checkSize(upload);
			const id = crypto.randomUUID();
			await store(await prepareFile(upload), access, async (values) => {
				await db.insert(media).values({ id, ...values, upload: true, access, owner });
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
			if (!old) throw new ContentError(m.this_file_no_longer_exists());
			if (old.widths && !isImage(upload)) {
				// Blocks that show it would have no image anymore.
				throw new ContentError(m.replace_it_with_a_jpeg_png_webp());
			}
			checkAccess(old.access, isImage(upload));

			await store(await prepare(upload), old.access, async (values) => {
				// A name that was chosen in the library stays. That of the old file doesn't.
				const name = old.name === old.fileName ? values.name : old.name;
				const updated = await db
					.update(media)
					.set({ ...values, name })
					.where(and(eq(media.id, id), eq(media.folder, old.folder)))
					.returning({ id: media.id });
				if (!updated.length) throw changedMeanwhile();
			});
			await deleteFiles([...listKeys(old), ...listDerivedKeys(old)]);
			return id;
		},

		/** The files that pass all filters, and whose name or alt text contains the search. */
		async list({
			search,
			imagesOnly,
			usableOnly,
			page,
			order,
			...filters
		}: ListMediaQuery): Promise<Paginated<MediaItem>> {
			const filter = and(
				isInLibrary,
				contains(search, media.name, media.alt),
				imagesOnly ? isNotNull(media.widths) : undefined,
				usableOnly ? isUsable : undefined,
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

		/**
		 * Files by their id. Those that were deleted are missing, and so are private ones of the library,
		 * unless it is for something that visitors don't see.
		 */
		async getFiles(ids: string[], { includePrivate = false } = {}): Promise<Map<string, CmsFile>> {
			if (!ids.length) return new Map();
			const rows = await db
				.select()
				.from(media)
				.where(and(inArray(media.id, ids), includePrivate ? undefined : isUsable));
			return new Map(rows.map((row) => [row.id, toFile(row)]));
		},

		/** Whether any of these is a private file of the library. What visitors uploaded isn't in it. */
		async hasPrivate(ids: string[]): Promise<boolean> {
			if (!ids.length) return false;
			return !!(await db.$count(media, and(inArray(media.id, ids), not(isUsable))));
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

		/**
		 * Changes only what is given. An image that is only decoration has no alt text, so that screen
		 * readers skip it. A file can't become private while something that visitors see has it. Its old
		 * addresses stop working then.
		 */
		async update(
			id: string,
			{
				name,
				alt,
				decorative,
				access: newAccess
			}: { name?: string; alt?: string; decorative?: boolean; access?: MediaAccess }
		): Promise<void> {
			const [old] = await db
				.select()
				.from(media)
				.where(and(eq(media.id, id), isInLibrary));
			if (!old) throw new ContentError(m.this_file_no_longer_exists());
			const access = newAccess ?? old.access;
			checkAccess(access, !!old.widths);
			const isHiding = access === 'private' && old.access !== 'private';

			const save = (changes: Partial<MediaRow> = {}) =>
				db.transaction(async (tx) => {
					// Waits for what is being published with it, and makes later ones wait.
					const [current] = await tx
						.select({ folder: media.folder, access: media.access })
						.from(media)
						.where(eq(media.id, id))
						.for('update');
					if (current?.folder !== old.folder || current.access !== old.access) {
						throw changedMeanwhile();
					}
					if (isHiding) await requireHidden(tx, id);
					await tx
						.update(media)
						.set({ name, alt: decorative ? '' : alt, decorative, access, ...changes })
						.where(eq(media.id, id));
				});

			if (toDirectory(access) === toDirectory(old.access)) return save();

			// Before its files are copied, which can take a while.
			if (isHiding) await requireHidden(db, id);
			await store(await readPrepared(old), access, ({ folder }) => save({ folder }));
			await deleteFiles([...listKeys(old), ...listDerivedKeys(old)]);
		},

		/** Changes only the alt text. An image that is only decoration has none. */
		async setAlt(id: string, alt: string, decorative: boolean): Promise<void> {
			await db
				.update(media)
				.set({ alt: decorative ? '' : alt, decorative })
				.where(eq(media.id, id));
		},

		/** Where these files are used. */
		findUsage: (ids: string[], isVisible?: IsVisible): Promise<Usage> =>
			findUsage(db, config, ids, { isVisible }),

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
				href: `${MEDIA_FILES_PATH}/${toKey(toPublic(favicon.folder), iconName(size))}`
			}));
		},

		/**
		 * What the CMS serves at a path: a size of an image, one made from it, or the download of a file.
		 * `findUser` says who asks, for a file that isn't public. Others don't find out that there is a
		 * private one. With `isSigned`, the app lets everyone download it who has this address.
		 */
		async read(
			path: string,
			findUser?: () => Promise<FileReader | undefined>,
			isSigned = false
		): Promise<FoundFile | undefined> {
			const [, folder, name] = STORED_KEY.exec(path) ?? [];
			if (folder && name) {
				// The path says enough about images, which pages can have many of.
				const isPrivate = isPrivateKey(path);
				if (isPrivate && !seesPrivate(await findUser?.())) return;
				if (IMAGE_NAME.test(name)) {
					const body = await storage.get(path);
					return body && { body, contentType: WEBP, immutable: !isPrivate, private: isPrivate };
				}
				if (isPrivate) return;

				const [, size] = ICON_NAME.exec(name) ?? [];
				if (size) {
					const body = (await storage.get(path)) ?? (await makeIcon(folder, Number(size)));
					return body && { body, contentType: PNG, immutable: true };
				}
				if (name === SHARE_IMAGE.name) {
					const body = (await storage.get(path)) ?? (await makeShareImage(folder));
					return body && { body, contentType: JPEG, immutable: true };
				}
				return;
			}

			// The name is only there to be read, so that links also work once the file is replaced.
			const [id = ''] = path.split('/');
			const [row] = await db.select().from(media).where(eq(media.id, id));
			if (!row) return;
			const isPrivate = row.access !== 'public';
			if (isPrivate && !isSigned && !(await canOpen(row, await findUser?.()))) {
				return row.access === 'logged-in' ? { loginRequired: true } : undefined;
			}

			const key = largestKey(row);
			// Images are stored without the header that makes them a download.
			const address = row.widths ? undefined : getPublicUrl(key);
			if (address) return { redirect: address };

			const body = await storage.get(key);
			return (
				body && {
					body,
					size: row.widths ? undefined : row.size,
					...downloadHeaders(row.type, downloadName(row)),
					immutable: false,
					private: isPrivate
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
			.where(isPublicIn(folder));
		const source = row && (await readStored(largestKey(row.image)));
		if (!source) return;

		// iOS shows transparent parts in black.
		const icon = await convertIcon(source, { size, opaque: kind.rel === 'apple-touch-icon' });
		await storage.put(toKey(toPublic(folder), iconName(size)), icon, { contentType: PNG });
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
			.where(and(isPublicIn(folder), isNotNull(media.widths)));
		const source = row && (await readStored(largestKey(row)));
		if (!source) return;

		const image = await convertShareImage(source);
		await storage.put(toKey(toPublic(folder), SHARE_IMAGE.name), image, { contentType: JPEG });
		return new Blob([image]).stream();
	}

	async function readStored(key: string): Promise<Uint8Array<ArrayBuffer> | undefined> {
		const file = await storage.get(key);
		return file && new Uint8Array(await new Response(file).arrayBuffer());
	}

	/** The files that a row has now, to save them somewhere else. */
	async function readPrepared(row: MediaRow): Promise<Prepared> {
		const { name, type, width, height, widths, keyName, fileName, size } = row;
		const files = await Promise.all(
			listNames(row).map(async (name) => {
				const file = await readStored(toKey(row, name));
				if (!file) throw new ContentError(m.this_file_is_missing_in_the_storage());
				return { name, file };
			})
		);
		const folder = crypto.randomUUID();
		return {
			files,
			headers: widths ? { contentType: WEBP } : downloadHeaders(type, downloadName(row)),
			values: { folder, name, type, width, height, widths, keyName, fileName, size }
		};
	}

	/**
	 * Visitors only get their own private files. What they sent is often personal, so other users need a
	 * role that lets them see all uploads, or an item that has it. Private files of the library have a
	 * permission of their own.
	 */
	async function canOpen(
		{ id, access, owner, upload }: Pick<MediaRow, 'id' | 'access' | 'owner' | 'upload'>,
		user: FileReader | undefined
	): Promise<boolean> {
		if (!user) return false;
		if (access === 'logged-in' || user.id === owner) return true;
		if (!isEditor(user)) return false;
		if (!upload) return seesPrivate(user);
		const holder = toHolder(user);
		if (can(holder, 'uploads.view')) return true;
		const holders = await findHolders(db, config, [id], (collection) =>
			canUseItems(holder, collection, 'view')
		);
		return holders.has(id);
	}

	/** Refuses to hide a file from visitors that something they see has, drafts included. */
	async function requireHidden(db: Pick<Database, 'select' | '$count'>, id: string): Promise<void> {
		const places = describeUsage(await findUsage(db, config, [id], { publicOnly: true }));
		if (places) {
			throw new ContentError(m.it_cant_be_private_while_has_it({ places }));
		}
	}

	/** Saves the files, then the row that leads to them. */
	async function store(
		{ files, headers, values }: Prepared,
		access: MediaAccess,
		save: (values: Prepared['values']) => Promise<void>
	): Promise<void> {
		const keyOf = (name: string) => toKey({ access, folder: values.folder }, name);
		try {
			await Promise.all(files.map(({ name, file }) => storage.put(keyOf(name), file, headers)));
			await save(values);
		} catch (error) {
			// Nothing would lead to these files anymore.
			await deleteFiles(files.map(({ name }) => keyOf(name)));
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

	/** Undefined if the file has to go through the app, as private ones always do. */
	function getPublicUrl(key: string): string | undefined {
		return isPrivateKey(key) ? undefined : storage.publicUrl?.(key);
	}

	function toImage(row: MediaRow): CmsImage | undefined {
		const { widths, width, height, alt } = row;
		const toImageUrl = (width: number) => {
			const key = toKey(row, imageName(width));
			return getPublicUrl(key) ?? `${MEDIA_FILES_PATH}/${key}`;
		};
		if (!widths || !width || !height) return;
		const fallback = widths.findLast((size) => size <= FALLBACK_WIDTH) ?? width;

		return {
			src: toImageUrl(fallback),
			srcset: widths.map((size) => `${toImageUrl(size)} ${size}w`).join(', '),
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
		const { id, decorative, access, createdAt } = row;
		return { id, decorative, access, createdAt, ...toFile(row) };
	}
}

function isImage({ type }: Upload): boolean {
	return IMAGE_TYPES.includes(type);
}

function prepare(upload: Upload): Promise<Prepared> {
	return isImage(upload) ? prepareImage(upload) : prepareFile(upload);
}

/** Someone who asks for a file. Those who can use the admin panel have `permissions`. */
export type FileReader = Pick<SiteUser, 'id' | 'role'> & { permissions?: readonly string[] };

const isEditor = (user: FileReader | undefined): boolean => !!user && user.role !== VISITOR_ROLE;

const toHolder = ({ role, permissions = [] }: FileReader) => ({ role, permissions });

/** Whether someone can open the private files of the library. */
const seesPrivate = (user: FileReader | undefined): boolean =>
	!!user && isEditor(user) && can(toHolder(user), 'private-media.view');

/** The addresses of images only say if they are private, and pages with them are for everyone. */
function checkAccess(access: MediaAccess, isImage: boolean): void {
	if (isImage && access === 'logged-in') {
		throw new ContentError(m.images_can_only_be_public_or_private());
	}
}

const changedMeanwhile = () => new ContentError(m.someone_else_just_changed_this_file_try());

async function readBytes(upload: Upload) {
	return new Uint8Array(await upload.arrayBuffer());
}

async function prepareImage(upload: Upload): Promise<Prepared> {
	const { name } = upload;
	const { width, height, sizes } = await convertImage(await readBytes(upload));
	const folder = crypto.randomUUID();

	return {
		files: sizes.map((size) => ({ name: imageName(size.width), file: size.file })),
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
		files: [{ name: keyName, file: bytes }],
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

/** Everything that not everyone can open is kept together, apart from the rest. */
const toDirectory = (access: MediaAccess) => (access === 'public' ? 'public' : 'private');

const toKey = ({ access, folder }: Place, name: string) =>
	`${toDirectory(access)}/${folder}/${name}`;

const toPublic = (folder: string): Place => ({ access: 'public', folder });

const isPublicIn = (folder: string) => and(eq(media.folder, folder), eq(media.access, 'public'));

const imageName = (width: number) => `${width}.webp`;

const iconName = (size: number) => `icon-${size}.png`;

/** What may have been made from an image: the icons if it is or was the favicon, and the one for shared links. */
function listDerivedKeys(row: MediaRow): string[] {
	if (!row.widths || row.access !== 'public') return [];
	const names = [...SITE_ICONS.map(({ size }) => iconName(size)), SHARE_IMAGE.name];
	return names.map((name) => toKey(row, name));
}

/** The names of a file in its folder, or of all sizes of an image from small to large. */
const listNames = ({ widths, keyName }: MediaRow): string[] =>
	widths?.map(imageName) ?? [keyName ?? ''];

const listKeys = (row: MediaRow): string[] => listNames(row).map((name) => toKey(row, name));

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
