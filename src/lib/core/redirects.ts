import * as v from 'valibot';
import { pageIdSchema, templatePathSchema } from './page-settings.js';
import { normalizePath } from './paths.js';
import { fillTemplatePath, isTemplatePath, matchTemplatePath, SLUG_PLACEHOLDER } from './slugs.js';

/** Only used to read paths as addresses. */
const BASE = 'http://site.invalid';

export interface RedirectTarget {
	/** What to send to the browser. */
	href: string;
	/** The path, if the target is on this site. */
	path?: string;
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
		return { href: encodeURI(path) + url.search + url.hash, path };
	} catch {
		// A stray `%`.
		return;
	}
}

/**
 * Where a path leads. `find` gives the target of the redirect from exactly a path. One from
 * `/posts/[slug]` is for every path right below `/posts` that has none of its own.
 */
export function resolveTarget(
	path: string,
	find: (from: string) => string | undefined
): RedirectTarget | undefined {
	const own = find(path);
	if (own !== undefined) return parseTarget(own);

	const match = matchTemplatePath(path);
	const target = match && find(match.template);
	return target === undefined
		? undefined
		: parseTarget(fillTemplatePath(target, match?.slug ?? ''));
}

/** Whether a redirect would, through the ones that exist, end up where it started. */
export function isLoop(
	redirect: { from: string; to: string },
	existing: { from: string; to: string }[]
): boolean {
	const all = [...existing, redirect];
	const targets = new Map(all.map(({ from, to }) => [from, to]));
	const find = (from: string) => targets.get(from);

	if (!isTemplatePath(redirect.from)) return returns(redirect.from, find);

	// Any slug may lead back, and those of the other redirects may do so where the rest doesn't.
	const slugs = all.map(({ from }) => matchTemplatePath(from)?.slug ?? 'any-other-slug');
	return slugs.some((slug) => returns(fillTemplatePath(redirect.from, slug), find));
}

function returns(start: string, find: (from: string) => string | undefined): boolean {
	const visited = new Set<string>();
	let path = resolveTarget(start, find)?.path;

	while (path !== undefined && !visited.has(path)) {
		if (path === start) return true;
		visited.add(path);
		path = resolveTarget(path, find)?.path;
	}

	return false;
}

/** Permanent ones make search engines replace the old address with the new one. */
export const REDIRECT_TYPES = ['permanent', 'temporary'] as const;

export type RedirectType = (typeof REDIRECT_TYPES)[number];

export const redirectIdSchema = v.object({ id: v.pipe(v.string(), v.uuid()) });

const saveRedirectEntries = v.object({
	/**
	 * Missing for a new redirect. It isn't named `id`, because SvelteKit fills in a missing `id` with
	 * the key of the form.
	 */
	redirectId: v.optional(redirectIdSchema.entries.id),
	from: templatePathSchema,
	to: v.pipe(
		v.string('Enter where it goes'),
		v.trim(),
		v.nonEmpty('Enter where it goes'),
		v.maxLength(2048, 'Use a shorter address'),
		v.check(
			(target) => parseTarget(target) !== undefined,
			'Enter a path like /about, or a full address starting with https://'
		)
	),
	type: v.optional(v.picklist(REDIRECT_TYPES, 'Choose a type'), 'permanent')
});

export const saveRedirectSchema = v.pipe(
	saveRedirectEntries,
	v.forward(
		v.check(
			({ from, to }) => isTemplatePath(from) || !to.includes(SLUG_PLACEHOLDER),
			'Only use [slug] here if the other path ends with it'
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
	to: string;
	type: RedirectType;
	/** A live page has the path, and pages go first. */
	unused: boolean;
}
