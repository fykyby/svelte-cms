export interface FileHeaders {
	contentType: string;
	/** Set for files that must be downloaded instead of opened. */
	contentDisposition?: string;
}

/** Where the files of the media library are kept. Keys look like `<id>/<name>`. */
export interface MediaStorage {
	/** The headers are for storages that visitors load files from directly. */
	put(key: string, file: Uint8Array<ArrayBuffer>, headers: FileHeaders): Promise<void>;
	/** Undefined if there is no such file. */
	get(key: string): Promise<ReadableStream | undefined>;
	/** Files that don't exist are fine. */
	delete(keys: string[]): Promise<void>;
	/** The address of a file, if visitors can load it without going through the app. */
	publicUrl?(key: string): string;
}

/** A file never changes: another upload gets another key. */
export const CACHE_CONTROL = 'public, max-age=31536000, immutable';
