import { invalid } from '@sveltejs/kit';
import { ContentError } from '../core/content.js';
import { FieldError } from './services/errors.js';

/** Shows mistakes in the content as errors in the form. Anything else is a real failure. */
export async function orInvalid<T>(
	action: Promise<T>,
	fieldIssue?: (message: string) => Parameters<typeof invalid>[number]
): Promise<T> {
	try {
		return await action;
	} catch (error) {
		if (error instanceof FieldError && fieldIssue) invalid(fieldIssue(error.message));
		if (error instanceof ContentError) invalid(error.message);
		throw error;
	}
}
