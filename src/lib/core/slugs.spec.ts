import { describe, expect, it } from 'vitest';
import {
	createSlugId,
	fillTemplatePath,
	findSlugProblem,
	findTemplatePathProblem,
	matchTemplatePath,
	toSlug
} from './slugs.js';

describe('matchTemplatePath', () => {
	it.each([
		['/posts/hello', { template: '/posts/[slug]', slug: 'hello' }],
		['a/b/hello/', { template: '/a/b/[slug]', slug: 'hello' }],
		['/hello', { template: '/[slug]', slug: 'hello' }]
	])('splits "%s"', (path, match) => {
		expect(matchTemplatePath(path)).toEqual(match);
	});

	it.each(['/', '/posts/[slug]', '/posts/_x'])('finds no item in "%s"', (path) => {
		expect(matchTemplatePath(path)).toBeUndefined();
	});
});

it('fills in slugs as they are', () => {
	expect(fillTemplatePath('/posts/[slug]', 'a$&b')).toBe('/posts/a$&b');
});

describe('findTemplatePathProblem', () => {
	it.each(['/posts/[slug]', '/[slug]', '/about', '/'])('accepts "%s"', (path) => {
		expect(findTemplatePathProblem(path)).toBeUndefined();
	});

	it.each(['/[slug]/more', '/posts/[id]', '/_/[slug]', '/posts/x[slug]'])(
		'refuses "%s"',
		(path) => {
			expect(findTemplatePathProblem(path)).toBeTruthy();
		}
	);
});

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
