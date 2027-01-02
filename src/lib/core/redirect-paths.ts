import { m } from '../paraglide/messages.js';
import { findTemplatePathProblem, isTemplatePath, matchTemplatePath } from './item-paths.js';
import type { PathValues } from './item-paths.js';
import { findPathProblem, normalizePath } from './paths.js';

/*
 * What a redirect can be from: a path, `/posts/[slug]` for the items of a collection, `/blog/*` for
 * everything below a path, or `/?p=123` for a path with something after it, as older systems have.
 */

const WILDCARD = '*';
const WILDCARD_END = `/${WILDCARD}`;

/** Splits `/posts/[slug]?a=1` after the path. */
export function splitAddress(address: string): { path: string; suffix: string } {
	const end = address.search(/[?#]/);
	const path = end < 0 ? address : address.slice(0, end);
	return { path, suffix: address.slice(path.length) };
}

/** Whether a path stands for everything below it, like `/blog/*`. */
export const isWildcardPath = (path: string) => path.endsWith(WILDCARD_END);

/** Whether a redirect is only for a path with certain parameters, like `/?p=123`. */
export const hasQuery = (from: string) => from.includes('?');

/** Whether a redirect is for more than one path. */
export const isPattern = (from: string) => isTemplatePath(from) || isWildcardPath(from);

/** The path to look for, the parameters in an order that is always the same. */
export function normalizeRedirectPath(from: string): string {
	const { path, suffix } = splitAddress(from.trim());
	const query = new URLSearchParams(suffix);
	query.sort();
	return normalizePath(path) + (query.size ? `?${query}` : '');
}

/** Why a redirect can't be from this, or undefined if it can. */
export function findRedirectPathProblem(from: string): string | undefined {
	const { path, suffix } = splitAddress(from);
	if (suffix) {
		if (suffix.includes('#')) return m.leave_out_the_and_what_follows_browsers();
		if (!new URLSearchParams(suffix).size) return m.add_a_parameter_after_the_such_as();
		return findPathProblem(path);
	}
	const normalized = normalizePath(path);
	if (!isWildcardPath(normalized)) {
		return normalized.includes(WILDCARD)
			? m.only_the_last_part_can_be_such()
			: findTemplatePathProblem(normalized);
	}
	return findPathProblem(normalized.slice(0, -WILDCARD_END.length));
}

/** Reads what a path has in the places that the redirect leaves open. */
export function matchPattern(path: string, from: string): PathValues | undefined {
	if (!isWildcardPath(from)) return matchTemplatePath(path, from);
	const start = from.slice(0, -WILDCARD.length);
	const rest = path.slice(start.length);
	return path.startsWith(start) && rest ? new Map([[WILDCARD, rest]]) : undefined;
}

/** Whether a path with a query has all parameters that the redirect asks for. It can have others. */
export function matchesQuery(address: string, from: string): boolean {
	const [actual, wanted] = [splitAddress(address), splitAddress(from)];
	if (actual.path !== wanted.path) return false;
	const params = new URLSearchParams(actual.suffix.replace(/#.*$/, ''));
	return [...new URLSearchParams(wanted.suffix)].every(([name, value]) =>
		params.getAll(name).includes(value)
	);
}

/** Whether a target gets the part that the `*` stands for. */
export const hasWildcard = (to: string) => isWildcardPath(splitAddress(to).path);

/** Puts what the `*` stood for in a target like `/news/*`. */
export function fillWildcard(to: string, values: PathValues): string {
	const rest = values.get(WILDCARD);
	const { path, suffix } = splitAddress(to);
	if (rest === undefined || !isWildcardPath(path)) return to;
	return (
		path.slice(0, -WILDCARD.length) + rest.split('/').map(encodeURIComponent).join('/') + suffix
	);
}

/** Items first, as `/blog/[slug]` says more than `/blog/*`, and then the one with the longest path. */
export function compareWildcards(a: string, b: string): number {
	const [first, second] = [isWildcardPath(a), isWildcardPath(b)];
	return first && second ? b.length - a.length : Number(first) - Number(second);
}
