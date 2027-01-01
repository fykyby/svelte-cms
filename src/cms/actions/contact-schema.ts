import * as v from 'valibot';
import { uploadedFile } from '#lib/index.ts';

const line = (missing: string) =>
	v.pipe(v.string(missing), v.trim(), v.nonEmpty(missing), v.maxLength(200, 'This is too long'));

/**
 * The browser checks it before it sends the form, and the server again. A file that is too large has to
 * be refused in the browser: above `BODY_SIZE_LIMIT`, the server stops reading, and the browser may wait
 * forever.
 */
export const contactSchema = v.object({
	name: line('Enter your name'),
	email: v.pipe(line('Enter your email address'), v.email('Enter a valid email address')),
	message: v.pipe(
		v.string('Enter a message'),
		v.trim(),
		v.nonEmpty('Enter a message'),
		v.maxLength(5000, 'Use at most 5000 characters')
	),
	attachment: v.optional(
		v.pipe(uploadedFile(), v.maxSize(5 * 1024 * 1024, 'Use a file of up to 5 MB'))
	)
});
