import { and, eq } from 'drizzle-orm';
import { ContentError } from '../../core/content.js';
import { isId } from '../../core/fields.js';
import { describeUploadLimit, type CmsFile } from '../../core/media.js';
import type { Database } from '../db/index.js';
import { media } from '../db/schema.js';
import { signLink } from '../media/signed-links.js';
import type { MediaService } from './media.js';
import { readOwner, type OwnerOptions } from './owners.js';

export type AppFileService = ReturnType<typeof createAppFileService>;

export interface UploadOptions {
	/** Lets everyone open it. Without it, only its owner and those who can use the admin panel can. */
	public?: boolean;
	/** The extensions that it can have, like `['pdf', 'jpg']`. Anything if this is left out. */
	accept?: string[];
	/** In bytes. Never more than the `maxUploadSize` of `createCms`. */
	maxSize?: number;
	/** The id of the user it belongs to, who can download it. */
	owner?: string;
}

export interface LinkOptions {
	/** How long it works. Defaults to 5. */
	minutes?: number;
}

/** A file, with what only code needs to know. */
export interface AppFile extends CmsFile {
	id: string;
	/** Whether only its owner and those who can use the admin panel can download it. */
	private: boolean;
	/** The id of the user it belongs to, if it was uploaded with one. */
	owner: string | undefined;
}

/**
 * What visitors upload, for the app's own code. Never finds files of the media library, as ids can come
 * from visitors. Checks no permissions.
 */
export function createAppFileService(
	db: Database,
	files: Pick<MediaService, 'receive' | 'getFiles' | 'deleteUploads' | 'maxUploadBytes'>,
	secret: string
) {
	return {
		/** Saves a file, and returns its id for a `file()` field. Throws a `ContentError` if it isn't allowed. */
		async upload(
			file: File,
			{ public: isPublic = false, accept, maxSize = Infinity, owner }: UploadOptions = {}
		): Promise<string> {
			if (!file.size) throw new ContentError('This file is empty');
			const limit = Math.min(maxSize, files.maxUploadBytes);
			if (file.size > limit) throw new ContentError(describeUploadLimit(limit));
			// The type that a browser sends isn't any safer, and it doesn't know that of many files.
			const extension = /\.([^.]+)$/.exec(file.name)?.[1]?.toLowerCase() ?? '';
			if (accept && !accept.some((allowed) => allowed.toLowerCase() === extension)) {
				throw new ContentError(`Use one of these files: ${accept.join(', ')}`);
			}
			return files.receive(file, { access: isPublic ? 'public' : 'private', owner });
		},

		/** Undefined if there is no such file. */
		async get(id: string, options: OwnerOptions = {}): Promise<AppFile | undefined> {
			const row = await find(id, options);
			const file = row && (await files.getFiles([id])).get(id);
			return (
				file && { ...file, id, private: row.access !== 'public', owner: row.owner ?? undefined }
			);
		},

		/** Removes a file for good. False if there is no such file. */
		async delete(id: string, options: OwnerOptions = {}): Promise<boolean> {
			const row = await find(id, options);
			if (row) await files.deleteUploads([id]);
			return !!row;
		},

		/**
		 * A link that lets everyone who has it download a file for a few minutes, private ones and those of
		 * the media library too. For rules of your own, such as who bought something: check them first, and
		 * only pass a file that an item has, never an address from a visitor. Make it when someone asks for
		 * the file, as it would expire in a page that is kept.
		 */
		getLink({ url }: Pick<CmsFile, 'url'>, { minutes = 5 }: LinkOptions = {}): Promise<string> {
			return Promise.resolve(signLink(secret, url, minutes));
		}
	};

	async function find(id: string, options: OwnerOptions) {
		const owner = readOwner(options);
		if (!isId(id)) return;
		const [row] = await db
			.select({ access: media.access, owner: media.owner })
			.from(media)
			.where(
				and(
					eq(media.id, id),
					eq(media.upload, true),
					owner === undefined ? undefined : eq(media.owner, owner)
				)
			);
		return row;
	}
}
