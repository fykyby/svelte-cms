export interface FileHeaders {
	contentType: string;
	/** Set for files that must be downloaded instead of opened. */
	contentDisposition?: string;
}

/** What the keys of files start with that not everyone can open. */
export const PRIVATE_PREFIX = 'private/';

export const isPrivateKey = (key: string): boolean => key.startsWith(PRIVATE_PREFIX);

/**
 * Where uploaded files are kept. Keys look like `public/<id>/<name>` or `private/<id>/<name>`. Visitors
 * must never get a private one without going through the app.
 */
export interface MediaStorage {
	/** The headers are for storages that visitors load files from directly. */
	put(key: string, file: Uint8Array<ArrayBuffer>, headers: FileHeaders): Promise<void>;
	/** Undefined if there is no such file. */
	get(key: string): Promise<ReadableStream | undefined>;
	/** Files that don't exist are fine. */
	delete(keys: string[]): Promise<void>;
	/** The address of a public file, if visitors can load it without going through the app. */
	publicUrl?(key: string): string;
}

/** A file never changes: another upload gets another key. */
export const CACHE_CONTROL = 'public, max-age=31536000, immutable';
