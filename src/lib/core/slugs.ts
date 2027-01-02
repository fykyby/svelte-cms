import { m } from '../paraglide/messages.js';
import { findPathProblem } from './path-rules.js';

/** The end of the path of a page that shows every item of a collection. */
export const SLUG_PLACEHOLDER = '[slug]';

/**
 * What fills in the slug of a new item: its title, or a random ID. Editors can change either, and
 * both take the place of `[slug]` in a path.
 */
export type SlugSource = 'title' | 'id';

/** What the admin panel calls the slugs of a collection. */
export const SLUG_LABELS: Record<SlugSource, () => string> = { title: m.slug, id: m.slug_id };

/** The name of the action to change one. */
export const getEditSlugLabel = ({ slug }: { slug: SlugSource }): string =>
	slug === 'id' ? m.edit_id() : m.edit_slug();

/** Why an item can't have this slug, or undefined if it can. */
export function findSlugProblem(slug: string): string | undefined {
	if (!slug) return m.enter_the_last_part_of_the_address();
	if (slug.includes('/')) return m.this_cant_contain_slashes();
	// Paths starting with one are reserved, and items can be right below the home page.
	if (slug.startsWith('_')) return m.this_cant_start_with_an_underscore();
	return findPathProblem(slug);
}

/** 32 characters, so that each byte picks one evenly. Without those that look alike: 0, 1, l and o. */
const ID_CHARACTERS = '23456789abcdefghijkmnpqrstuvwxyz';
const ID_LENGTH = 8;

/** Makes a random ID to use as a slug, like `k7m2xq9d`. It isn't a secret. */
export function createSlugId(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(ID_LENGTH));
	return Array.from(bytes, (byte) => ID_CHARACTERS[byte % ID_CHARACTERS.length]).join('');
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
