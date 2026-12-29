import { ContentError } from '../../core/content.js';

/** Something is wrong with the path itself, so the form shows it next to that field. */
export class PathError extends ContentError {}

export function isUniqueViolation(error: unknown): boolean {
	const cause = error instanceof Error ? error.cause : undefined;
	return typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === '23505';
}
