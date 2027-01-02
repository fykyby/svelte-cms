import { m } from '../paraglide/messages.js';
import { getLabel } from './labels.js';
import type { CollectionDefinition } from './definitions.js';
import { findPathProblem, normalizePath } from './paths.js';
import { findSlugProblem, SLUG_PLACEHOLDER } from './slugs.js';

/*
 * The page that shows the items of a collection has a path like `/posts/[slug]`. Parts before the
 * slug can come from what an item points to: `[category]` is the slug of its category, and
 * `[category.section]` that of the section of its category.
 */

/** The parts of an address by the name of their placeholder, such as `slug` or `category.section`. */
export type PathValues = ReadonlyMap<string, string>;

const SLUG = 'slug';
const TEMPLATE_END = `/${SLUG_PLACEHOLDER}`;
const NAME = String.raw`[\p{L}\p{N}_$-]+(?:\.[\p{L}\p{N}_$-]+)*`;
const PLACEHOLDER = new RegExp(String.raw`^\[(${NAME})\]$`, 'u');
/** Only whole parts of a path count, as brackets can mean something else in a query. */
const PLACEHOLDERS = new RegExp(String.raw`/\[(${NAME})\](?=[/?#]|$)`, 'gu');

const readPlaceholder = (segment: string) => PLACEHOLDER.exec(segment)?.[1];

/** Whether a path stands for all items of a collection, like `/posts/[slug]`. */
export function isTemplatePath(path: string): boolean {
	return path.endsWith(TEMPLATE_END);
}

/** The relations that a path has parts from, like `category` and `category.section`. */
export function findPathRelations(path: string): string[] {
	const names = [...path.matchAll(PLACEHOLDERS)].map(([, name = '']) => name);
	return [...new Set(names)].filter((name) => name !== SLUG);
}

/**
 * Puts values in a path like `/posts/[slug]`. An address can have more after its path. Undefined if
 * a value is missing.
 */
export function fillTemplatePath(path: string, values: PathValues): string | undefined {
	const slug = values.get(SLUG);
	if ([SLUG, ...findPathRelations(path)].some((name) => !values.has(name))) return;
	return path
		.replace(PLACEHOLDERS, (_, name: string) => `/${values.get(name)}`)
		.replaceAll(SLUG_PLACEHOLDER, () => slug ?? '');
}

/** Reads the parts of `/posts/hello` that `/posts/[slug]` has placeholders for. */
export function matchTemplatePath(path: string, template: string): PathValues | undefined {
	const parts = normalizePath(path).split('/');
	const expected = template.split('/');
	if (!isTemplatePath(template) || parts.length !== expected.length) return;

	const values = new Map<string, string>();
	for (const [index, segment] of expected.entries()) {
		const part = parts[index] ?? '';
		const name = readPlaceholder(segment);
		if (name === undefined) {
			if (part !== segment) return;
			continue;
		}
		if (findSlugProblem(part) || (values.get(name) ?? part) !== part) return;
		values.set(name, part);
	}
	return values;
}

/** Sorts `/posts/[slug]` before `/[category]/[slug]`, as it says more about what it is for. */
export function compareTemplatePaths(a: string, b: string): number {
	const toKey = (path: string) =>
		path
			.split('/')
			.map((segment) => (readPlaceholder(segment) === undefined ? '0' : '1'))
			.join('') + path;
	const [first, second] = [toKey(a), toKey(b)];
	return first < second ? -1 : first > second ? 1 : 0;
}

/** Like `findPathProblem`, but the path may end with `/[slug]`, with other placeholders before it. */
export function findTemplatePathProblem(path: string): string | undefined {
	const normalized = normalizePath(path);
	if (!isTemplatePath(normalized)) return findPathProblem(normalized);

	const segments = normalized.slice(0, -TEMPLATE_END.length).split('/');
	if (segments.includes(SLUG_PLACEHOLDER)) return m.only_the_last_part_can_be_slug();
	return findPathProblem(
		segments.map((segment) => (readPlaceholder(segment) === undefined ? segment : 'x')).join('/')
	);
}

/**
 * The relations that can be part of the address of an item. They are required and point to one item,
 * as an item has exactly one address.
 */
export function getPathRelations({ fields }: Pick<CollectionDefinition, 'fields'>): string[] {
	return findRequired(fields).filter((name) => name !== SLUG);
}

// Other collections can only be ones that were defined before, so this always ends.
function findRequired(fields: CollectionDefinition['fields']): string[] {
	return Object.entries(fields).flatMap(([key, field]) =>
		field.kind === 'relation' && field.required && !field.self
			? [key, ...findRequired(field.collection.fields).map((name) => `${key}.${name}`)]
			: []
	);
}

/** Why the page of a collection can't have a path because of its relations. */
export function findPathRelationProblem(
	path: string,
	collection: Pick<CollectionDefinition, 'name' | 'fields' | 'label'>
): string | undefined {
	const allowed = getPathRelations(collection);
	const wrong = findPathRelations(path).find((name) => !allowed.includes(name));
	if (wrong === undefined) return;
	return allowed.length
		? m.cant_be_part_of_this_path_use({
				wrong,
				allowed: allowed.map((name) => `[${name}]`).join(m.or())
			})
		: m.cant_be_part_of_this_path_as({ wrong, label: getLabel(collection) });
}
