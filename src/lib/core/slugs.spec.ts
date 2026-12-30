import { expect, it } from 'vitest';
import { createSlugId, findSlugProblem, toSlug } from './slugs.js';

it('makes IDs that can be used as slugs', () => {
	const ids = Array.from({ length: 200 }, createSlugId);
	expect(ids.every((id) => /^[2-9a-km-np-z]{8}$/.test(id))).toBe(true);
	expect(ids.some((id) => findSlugProblem(id))).toBe(false);
	expect(new Set(ids).size).toBe(ids.length);
});

it.each(['', 'a/b', '_hidden', '..', 'a b', '[slug]'])('refuses the slug "%s"', (slug) => {
	expect(findSlugProblem(slug)).toBeTruthy();
});

it.each([
	['Hello, world!', 'hello-world'],
	['  Zażółć gęślą jaźń ', 'zazolc-gesla-jazn'],
	["It's Straße №5", 'its-strasse-5'],
	['Привет мир', 'привет-мир'],
	['!!!', '']
])('turns "%s" into "%s"', (text, slug) => {
	expect(toSlug(text)).toBe(slug);
	if (slug) expect(findSlugProblem(slug)).toBeUndefined();
});
