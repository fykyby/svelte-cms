import * as v from 'valibot';
import { pageIdSchema, pathSchema } from './page-settings.js';
import { normalizePath } from './paths.js';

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

/** Whether a redirect would, through the ones that exist, end up where it started. */
export function isLoop(
	{ from, to }: { from: string; to: string },
	existing: { from: string; to: string }[]
): boolean {
	const targets = new Map(existing.map((redirect) => [redirect.from, redirect.to]));
	const visited = new Set<string>();
	let path = parseTarget(to)?.path;

	while (path !== undefined && !visited.has(path)) {
		if (path === from) return true;
		visited.add(path);
		path = parseTarget(targets.get(path) ?? '')?.path;
	}

	return false;
}

export const redirectIdSchema = v.object({ id: v.pipe(v.string(), v.uuid()) });

export const saveRedirectSchema = v.object({
	/**
	 * Missing for a new redirect. It isn't named `id`, because SvelteKit fills in a missing `id` with
	 * the key of the form.
	 */
	redirectId: v.optional(redirectIdSchema.entries.id),
	from: pathSchema,
	to: v.pipe(
		v.string('Enter where it goes'),
		v.trim(),
		v.nonEmpty('Enter where it goes'),
		v.maxLength(2048, 'Use a shorter address'),
		v.check(
			(target) => parseTarget(target) !== undefined,
			'Enter a path like /about, or a full address starting with https://'
		)
	)
});

/** `from` is the path the page had before it moved. */
export const redirectMovedPageSchema = v.object({ ...pageIdSchema.entries, from: pathSchema });

export type RedirectInput = v.InferOutput<typeof saveRedirectSchema>;

/** A row in the admin panel's list of redirects. */
export interface RedirectSummary {
	id: string;
	from: string;
	to: string;
	/** A live page has the path, and pages go first. */
	unused: boolean;
}
