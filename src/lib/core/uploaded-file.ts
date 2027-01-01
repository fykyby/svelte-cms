import * as v from 'valibot';

/**
 * A file in a form, for the schema of a remote function. Use it instead of Valibot's `file()`, which
 * refuses every upload on Bun: SvelteKit passes on an object that only behaves like a `File`, and
 * `instanceof File` doesn't accept it there (https://github.com/oven-sh/bun/issues/25422).
 */
export function uploadedFile(message = 'Choose a file') {
	return v.custom<File>(isFile, message);
}

function isFile(value: unknown): boolean {
	return (
		value instanceof File ||
		// On Bun, blobs pass this too, but they have no name.
		(Object.prototype.isPrototypeOf.call(File.prototype, value as object) &&
			typeof (value as File).name === 'string')
	);
}
