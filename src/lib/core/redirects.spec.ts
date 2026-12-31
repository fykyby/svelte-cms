import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import {
	fillTarget,
	findMissingRelations,
	findRedirects,
	isLoop,
	parseTarget,
	saveRedirectSchema
} from './redirects.js';

describe('parseTarget', () => {
	it.each([
		['/about', '/about', '/about'],
		['/about/?a=1#team', '/about?a=1#team', '/about'],
		['/o-nas/zażółć', '/o-nas/za%C5%BC%C3%B3%C5%82%C4%87', '/o-nas/zażółć'],
		['/za%C5%BC', '/za%C5%BC', '/zaż'],
		['https://example.com/a b', 'https://example.com/a%20b', undefined]
	])('reads "%s"', (target, href, path) => {
		expect(parseTarget(target)).toEqual(path ? { href, path } : { href });
	});

	it.each([
		'',
		'about',
		'example.com',
		'//example.com',
		'/\\example.com',
		'/\t/example.com',
		'/.//example.com',
		'/%',
		'javascript:alert(1)',
		'https://'
	])('refuses "%s"', (target) => {
		expect(parseTarget(target)).toBeUndefined();
	});
});

describe('isLoop', () => {
	const existing = [
		{ from: '/a', to: '/b?x=1' },
		{ from: '/b', to: '/c' },
		{ from: '/out', to: 'https://example.com/a' }
	];

	it.each([
		['/x', '/x'],
		['/x', '/x/#top'],
		['/c', '/a'],
		['/c', '/b']
	])('finds that %s to %s never ends', (from, to) => {
		expect(isLoop({ from, to }, existing)).toBe(true);
	});

	it.each([
		['/x', '/a'],
		['/a', '/out'],
		['/x', 'https://example.com/x']
	])('allows %s to %s', (from, to) => {
		expect(isLoop({ from, to }, existing)).toBe(false);
	});

	it('stops at a loop that was already there', () => {
		const loop = [
			{ from: '/a', to: '/b' },
			{ from: '/b', to: '/a' }
		];
		expect(isLoop({ from: '/x', to: '/a' }, loop)).toBe(false);
	});
});

describe('redirects for all items of a collection', () => {
	const redirects = [
		{ from: '/[category]/[slug]', to: '/c/[category]/[slug]' },
		{ from: '/posts/[slug]', to: '/news/[slug]' },
		{ from: '/posts/special', to: '/about' }
	];
	const resolve = (path: string) => findRedirects(path, redirects).map(fillTarget)[0];

	it('keeps the slug', () => {
		expect(resolve('/posts/hello')).toEqual({
			href: '/news/hello',
			path: '/news/hello'
		});
	});

	it('goes after a redirect for exactly that path', () => {
		expect(resolve('/posts/special')?.href).toBe('/about');
	});

	it.each(['/posts', '/posts/a/b'])('leaves "%s" alone', (path) => {
		expect(resolve(path)).toBeUndefined();
	});

	it('keeps the relations', () => {
		expect(resolve('/work/hello')?.href).toBe('/c/work/hello');
	});

	it('leads nowhere without a relation that its target has', () => {
		const redirect = { from: '/posts/[slug]', to: '/[category]/[slug]' };
		expect(findMissingRelations(redirect)).toEqual(['category']);
		expect(findRedirects('/posts/a', [redirect]).map(fillTarget)).toEqual([undefined]);
		expect(findMissingRelations({ from: '/x/[category]/[slug]', to: redirect.to })).toEqual([]);
	});

	it('finds loops with relations', () => {
		const forth = { from: '/a/[category]/[slug]', to: '/b/[category]/[slug]' };
		expect(isLoop({ from: '/b/[category]/[slug]', to: forth.from }, [forth])).toBe(true);
		expect(isLoop({ from: '/b/[other]/[slug]', to: '/a/x/[slug]' }, [forth])).toBe(true);
		expect(isLoop(forth, [{ from: '/b/x/one', to: '/a/x/one' }])).toBe(true);
		expect(isLoop(forth, [{ from: '/b/x/one', to: '/a/y/one' }])).toBe(false);
		expect(isLoop(forth, [])).toBe(false);
	});

	it('finds loops', () => {
		const back = { from: '/news/[slug]', to: '/posts/[slug]' };
		const forth = { from: '/posts/[slug]', to: '/news/[slug]' };
		const all = [forth];
		expect(isLoop(back, all)).toBe(true);
		expect(isLoop({ from: '/news/one', to: '/posts/one' }, all)).toBe(true);
		expect(isLoop({ from: '/news/one', to: '/posts/two' }, all)).toBe(false);
		expect(isLoop(forth, [{ from: '/news/one', to: '/posts/one' }])).toBe(true);
		expect(isLoop(forth, [])).toBe(false);
	});

	it('only allows [slug] at the end, and in the target if the path has it', () => {
		const accepts = (from: string, to: string) => v.is(saveRedirectSchema, { from, to });
		expect(accepts('/posts/[slug]', '/news/[slug]')).toBe(true);
		expect(accepts('/posts/[slug]', '/news')).toBe(true);
		expect(accepts('/posts', '/news/[slug]')).toBe(false);
		expect(accepts('/posts', '/[category]/news')).toBe(false);
		expect(accepts('/posts', '/news?a[b]=1')).toBe(true);
		expect(accepts('/[slug]/posts', '/news')).toBe(false);
	});

	it('needs a target, unless the path is gone', () => {
		const findIssues = (input: object) =>
			v.safeParse(saveRedirectSchema, input).issues?.map(({ message }) => message) ?? [];
		expect(findIssues({ from: '/a', to: '' })).toEqual(['Enter where it goes']);
		expect(findIssues({ from: '/a', to: 'about' })).toEqual([
			'Enter a path like /about, or a full address starting with https://'
		]);
		expect(findIssues({ from: '/a', type: 'gone' })).toEqual([]);
		// Both are shown at once.
		expect(findIssues({ from: '', to: '' })).toContain('Enter where it goes');
	});

	it('ends at a path that is gone', () => {
		const gone = { from: '/b', to: null };
		const others = [gone, { from: '/[slug]', to: '/a' }];
		expect(isLoop({ from: '/a', to: '/b' }, others)).toBe(false);
		expect(isLoop({ from: '/a', to: '/c' }, others)).toBe(true);
	});

	it('is permanent unless another type is chosen', () => {
		const parse = (type?: string) =>
			v.safeParse(saveRedirectSchema, { from: '/a', to: '/b', type });
		expect(parse().output).toMatchObject({ type: 'permanent' });
		expect(parse('temporary').output).toMatchObject({ type: 'temporary' });
		expect(parse('other').success).toBe(false);
	});
});
