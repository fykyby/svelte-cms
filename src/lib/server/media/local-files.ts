import { mkdir, open, rm, rmdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import type { MediaStorage } from './storage.js';

/**
 * Keeps uploaded files in a folder on the server. It must survive deploys, and with several servers they
 * all need to share it.
 */
export function localFiles(directory: string): MediaStorage {
	const root = resolve(directory);

	return {
		async put(key, file) {
			const path = join(root, key);
			await mkdir(dirname(path), { recursive: true });
			await writeFile(path, file);
		},
		async get(key) {
			try {
				// Opened first, so that a missing file is noticed before the response starts.
				const file = await open(join(root, key));
				return Readable.toWeb(file.createReadStream()) as unknown as ReadableStream;
			} catch (error) {
				if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
				throw error;
			}
		},
		async delete(keys) {
			await Promise.all(keys.map((key) => rm(join(root, key), { force: true })));

			const folders = new Set(keys.map((key) => dirname(join(root, key))));
			// Fails if something else is in there, which is then left alone.
			await Promise.all([...folders].map((folder) => rmdir(folder).catch(() => {})));
		}
	};
}
