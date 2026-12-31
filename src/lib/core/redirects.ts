import * as v from 'valibot';
import {
	compareTemplatePaths,
	fillTemplatePath,
	findPathRelations,
	isTemplatePath,
	type PathValues
} from './item-paths.js';
import { pageIdSchema, templatePathSchema } from './page-settings.js';
import {
	compareWildcards,
	fillWildcard,
	findRedirectPathProblem,
	hasQuery,
	hasWildcard,
	isPattern,
	isWildcardPath,
	matchesQuery,
	matchPattern,
	normalizeRedirectPath
} from './redirect-paths.js';
import { normalizePath } from './paths.js';
import { SLUG_PLACEHOLDER } from './slugs.js';

/** Only used to read paths as addresses. */
const BASE = 'http://site.invalid';

export interface RedirectTarget {
	/** What to send to the browser. */
	href: string;
	/** The path, if the target is on this site. */
	path?: string;
	/** The path with what follows it, such as `?p=123`. */
	address?: string;
}

/** Reads where a redirect goes: a path on the site, or a full web address. */
export function parseTarget(target: string): RedirectTarget | undefined {
	const isPath = target.startsWith('/');
	if ((!isPath && !/^https?:\/\//i.test(target)) || !URL.canParse(target, BASE)) return;

	const url = new URL(target, BASE);
	if (!isPath) return { href: url.href };
	// Such as `//example.com`, which is another site.
	if (url.origin !== BASE || url.pathname.startsWith('//')) return;

	try {
		const path = normalizePath(decodeURI(url.pathname));
		return { href: encodeURI(path) + url.search + url.hash, path, address: path + url.search };
	} catch {
		// A stray `%`.
		return;
	}
}

/** The part of a redirect that says where it leads. */
export interface RedirectEnds {
	from: string;
	/** Null for what is gone for good, and leads nowhere. */
	to: string | null;
}

export interface MatchedRedirect<T extends RedirectEnds> {
	redirect: T;
	/** What goes in its target. Missing if it is only for this path. */
	values?: PathValues;
}

/**
 * Finds the redirects for a path, the one to use first. One for certain parameters goes before one
 * from exactly the path, then comes `/posts/[slug]`, which is for every path right below `/posts`,
 * and at last `/posts/*`, which is for everything below it.
 */
function createFinder<T extends RedirectEnds>(
	redirects: T[]
): (path: string) => MatchedRedirect<T>[] {
	const own = new Map(redirects.map((redirect) => [redirect.from, redirect]));
	const queries = redirects
		.filter(({ from }) => hasQuery(from))
		.sort((a, b) => b.from.length - a.from.length);
	const patterns = redirects
		.filter(({ from }) => isPattern(from))
		.sort((a, b) => compareWildcards(a.from, b.from) || compareTemplatePaths(a.from, b.from));

	return (address) => {
		const [path = ''] = address.split('?');
		const redirect = own.get(path);
		return [
			...queries
				.filter(({ from }) => matchesQuery(address, from))
				.map((redirect) => ({ redirect })),
			...(redirect ? [{ redirect }] : []),
			...patterns.flatMap((redirect) => {
				const values = matchPattern(path, redirect.from);
				return values ? [{ redirect, values }] : [];
			})
		];
	};
}

export const findRedirects = <T extends RedirectEnds>(
	path: string,
	redirects: T[]
): MatchedRedirect<T>[] => createFinder(redirects)(path);

/** Where a redirect leads. Undefined if its target has a placeholder that its path doesn't have. */
export function fillTarget({
	redirect,
	values
}: MatchedRedirect<RedirectEnds>): RedirectTarget | undefined {
	if (redirect.to === null) return;
	if (isWildcardPath(redirect.from) && values) {
		return parseTarget(fillWildcard(redirect.to, values));
	}
	const target = values ? fillTemplatePath(redirect.to, values) : redirect.to;
	return target === undefined ? undefined : parseTarget(target);
}

/** The relations in a redirect's target that its own path has no value for. */
export function findMissingRelations({ from, to }: RedirectEnds): string[] {
	const known = findPathRelations(from);
	return findPathRelations(to ?? '').filter((name) => !known.includes(name));
}

/** Whether a redirect would, through the ones that exist, send visitors around in a circle. */
export function isLoop({ from, to }: RedirectEnds, existing: RedirectEnds[]): boolean {
	const added = { from, to };
	const all = [...existing, added];
	const find = createFinder(all);
	if (!isPattern(from)) return isInCircle(added, from, find);

	// Any address may lead back. A circle has the address of a redirect for one path, or only parts
	// that come from the targets, so these are all that have to be followed.
	const starts = all.flatMap(({ from, to }) => [
		fillWithAny(from),
		(to !== null && parseTarget(fillWithAny(to))?.address) || []
	]);
	return [...new Set(starts.flat())].some((start) => isInCircle(added, start, find));
}

/** Makes an address of a path like `/posts/[slug]` or `/blog/*`. */
function fillWithAny(path: string): string {
	if (hasWildcard(path)) return fillWildcard(path, new Map([['*', 'any-other-slug']]));
	const names = ['slug', ...findPathRelations(path)];
	return fillTemplatePath(path, new Map(names.map((name) => [name, 'any-other-slug']))) ?? path;
}

/** Browsers give up after about as many. */
const MAX_STEPS = 20;

interface Step {
	redirect: RedirectEnds;
	target: RedirectTarget | undefined;
}

/** Whether a path leads to a circle that goes through a redirect. */
function isInCircle(
	redirect: RedirectEnds,
	start: string,
	find: (path: string) => MatchedRedirect<RedirectEnds>[]
): boolean {
	/** The redirects that were followed, by their path. */
	const followed = new Map<string, RedirectEnds>();
	let path: string | undefined = start;

	while (path !== undefined && !followed.has(path) && followed.size < MAX_STEPS) {
		const step: Step | undefined = find(path)
			.map((match) => ({ redirect: match.redirect, target: fillTarget(match) }))
			.find(({ redirect, target }) => target || redirect.to === null);
		if (!step?.target) return false;
		followed.set(path, step.redirect);
		path = step.target.address;
	}
	if (path === undefined) return false;

	// Without a circle, the path gets longer each time, as from `/a/*` to `/a/b/*`.
	const used = [...followed.values()];
	return used.slice(Math.max(0, [...followed.keys()].indexOf(path))).includes(redirect);
}

/**
 * Permanent ones make search engines replace the old address with the new one. With `gone`, there is
 * no new one: they are told to forget the old address.
 */
export const REDIRECT_TYPES = ['permanent', 'temporary', 'gone'] as const;

export type RedirectType = (typeof REDIRECT_TYPES)[number];

export const REDIRECT_LABELS: Record<RedirectType, string> = {
	permanent: 'Permanent',
	temporary: 'Temporary',
	gone: 'Gone'
};

/** What a path without a live page leads to. */
export type ResolvedRedirect =
	{ type: Exclude<RedirectType, 'gone'>; href: string } | { type: 'gone' };

/** A path, `/posts/[slug]`, `/blog/*` or `/?p=123`. */
const redirectPathSchema = v.pipe(
	v.string('Enter a path'),
	v.trim(),
	v.nonEmpty('Enter a path'),
	v.maxLength(1024, 'Use a shorter path'),
	v.check(
		(path) => findRedirectPathProblem(path) === undefined,
		({ input }) => findRedirectPathProblem(input) ?? ''
	),
	v.transform(normalizeRedirectPath)
);

export const redirectIdSchema = v.object({ id: v.pipe(v.string(), v.uuid()) });

const saveRedirectEntries = v.object({
	/**
	 * Missing for a new redirect. It isn't named `id`, because SvelteKit fills in a missing `id` with
	 * the key of the form.
	 */
	redirectId: v.optional(redirectIdSchema.entries.id),
	from: redirectPathSchema,
	/** Missing or not used for what is gone. */
	to: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(2048, 'Use a shorter address')), ''),
	type: v.optional(v.picklist(REDIRECT_TYPES, 'Choose a type'), 'permanent')
});

export const saveRedirectSchema = v.pipe(
	saveRedirectEntries,
	// These also run while the other path is wrong, to show everything at once.
	v.forward(
		v.partialCheck(
			[['to'], ['type']],
			({ to, type }) => type === 'gone' || to !== '',
			'Enter where it goes'
		),
		['to']
	),
	v.forward(
		v.partialCheck(
			[['to'], ['type']],
			({ to, type }) => type === 'gone' || to === '' || parseTarget(to) !== undefined,
			'Enter a path like /about, or a full address starting with https://'
		),
		['to']
	),
	v.forward(
		v.check(
			({ from, to, type }) =>
				type === 'gone' ||
				isTemplatePath(from) ||
				!(to.includes(SLUG_PLACEHOLDER) || findPathRelations(to).length),
			'Only use [slug] or other placeholders here if the other path ends with [slug]'
		),
		['to']
	),
	v.forward(
		v.check(
			({ from, to, type }) => type === 'gone' || isWildcardPath(from) || !hasWildcard(to),
			'Only use * here if the other path ends with *'
		),
		['to']
	)
);

/** `from` is the path the page had before it moved. */
export const redirectMovedPageSchema = v.object({
	...pageIdSchema.entries,
	from: templatePathSchema
});

export type RedirectInput = v.InferOutput<typeof saveRedirectSchema>;

/** A row in the admin panel's list of redirects. */
export interface RedirectSummary {
	id: string;
	from: string;
	/** Null if its type is `gone`. */
	to: string | null;
	type: RedirectType;
	/** A live page has the path, and pages go first. */
	unused: boolean;
}
