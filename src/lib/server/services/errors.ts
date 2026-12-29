import { ContentError } from '../../core/content.js';

/** Something is wrong with one field, so the form shows it next to that field. */
export class FieldError extends ContentError {}

export class PathError extends FieldError {}

export class NameError extends FieldError {}

export class SlugError extends FieldError {}

export function isUniqueViolation(error: unknown): boolean {
	const cause = error instanceof Error ? error.cause : undefined;
	return typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === '23505';
}
