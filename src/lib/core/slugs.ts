import { findPathProblem, normalizePath } from './paths.js';

/** The end of the path of a page that shows every item of a collection. */
export const SLUG_PLACEHOLDER = '[slug]';

const TEMPLATE_END = `/${SLUG_PLACEHOLDER}`;

/** Whether a path stands for all items of a collection, like `/posts/[slug]`. */
export function isTemplatePath(path: string): boolean {
	return path.endsWith(TEMPLATE_END);
}

/** Puts an item's slug in a path like `/posts/[slug]`. */
export function fillTemplatePath(path: string, slug: string): string {
	return path.replace(SLUG_PLACEHOLDER, () => slug);
}

/** Splits `/posts/hello` into the path of the page for all items, and the slug of the item. */
export function matchTemplatePath(path: string): { template: string; slug: string } | undefined {
	const normalized = normalizePath(path);
	const end = normalized.lastIndexOf('/');
	const slug = normalized.slice(end + 1);
	if (findSlugProblem(slug)) return;
	return { template: normalized.slice(0, end) + TEMPLATE_END, slug };
}

/** Like `findPathProblem`, but the path may end with `/[slug]`. */
export function findTemplatePathProblem(path: string): string | undefined {
	const normalized = normalizePath(path);
	return findPathProblem(
		isTemplatePath(normalized) ? normalized.slice(0, -TEMPLATE_END.length) : normalized
	);
}

/** Why an item can't have this slug, or undefined if it can. */
export function findSlugProblem(slug: string): string | undefined {
	if (!slug) return 'Enter a slug';
	if (slug.includes('/')) return "A slug can't contain slashes";
	// Paths starting with one are reserved, and items can be right below the home page.
	if (slug.startsWith('_')) return "A slug can't start with an underscore";
	return findPathProblem(slug);
}

/** Letters that don't lose their mark when they are taken apart. */
const PLAIN_LETTERS: Record<string, string> = {
	ł: 'l',
	đ: 'd',
	ø: 'o',
	ı: 'i',
	ß: 'ss',
	æ: 'ae',
	œ: 'oe',
	þ: 'th',
	ð: 'd'
};

/** Suggests a slug: `Zażółć, gęślą!` becomes `zazolc-gesla`. Can be empty. */
export function toSlug(text: string): string {
	return text
		.toLowerCase()
		.normalize('NFD')
		.replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
		.normalize('NFC')
		.replace(/[łđøıßæœþð]/g, (letter) => PLAIN_LETTERS[letter] ?? letter)
		.replace(/['’]/g, '')
		.replace(/[^\p{L}\p{N}]+/gu, '-')
		.slice(0, 100)
		.replace(/^-+|-+$/g, '');
}
