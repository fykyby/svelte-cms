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
		expect(parseTarget(target)).toMatchObject(path ? { href, path } : { href });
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
		expect(resolve('/posts/hello')).toMatchObject({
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

describe('redirects for everything below a path', () => {
	const redirects = [
		{ from: '/*', to: 'https://old.test/*' },
		{ from: '/blog/*', to: '/news/*?from=blog' },
		{ from: '/blog/2020/*', to: '/archive' },
		{ from: '/blog/[slug]', to: '/posts/[slug]' }
	];
	const resolve = (path: string) => findRedirects(path, redirects).map(fillTarget)[0]?.href;

	it('uses the one that says the most', () => {
		expect(resolve('/blog/hello')).toBe('/posts/hello');
		expect(resolve('/blog/a/b')).toBe('/news/a/b?from=blog');
		expect(resolve('/blog/2020/05/hello')).toBe('/archive');
		expect(resolve('/blog')).toBe('https://old.test/blog');
		expect(resolve('/')).toBeUndefined();
	});

	it('keeps the rest of the path as it is', () => {
		expect(resolve('/x/zaż')).toBe('https://old.test/x/za%C5%BC');
		expect(resolve('/x/$&?#')).toBe('https://old.test/x/%24%26');
		expect(resolve('/\\else.test')).toBe('https://old.test/%5Celse.test');
	});

	it('finds loops, also those that make the path longer each time', () => {
		expect(isLoop({ from: '/a/*', to: '/a/b/*' }, [])).toBe(true);
		expect(isLoop({ from: '/a/*', to: '/a/b' }, [])).toBe(true);
		expect(isLoop({ from: '/a/*', to: '/b/*' }, [{ from: '/b/*', to: '/a/*' }])).toBe(true);
		expect(isLoop({ from: '/a/*', to: '/b/*' }, [{ from: '/b/x', to: '/c' }])).toBe(false);
		expect(isLoop({ from: '/a/*', to: '/a' }, [])).toBe(false);
		expect(isLoop({ from: '/a/*', to: '/*' }, [])).toBe(false);
	});

	it('only allows * at the end, and in the target if the path has it', () => {
		const accepts = (from: string, to: string) => v.is(saveRedirectSchema, { from, to });
		expect(accepts('/blog/*', '/news/*')).toBe(true);
		expect(accepts('/blog/*', '/news')).toBe(true);
		expect(accepts('/blog', '/news/*')).toBe(false);
		expect(accepts('/blog/*/x', '/news')).toBe(false);
		expect(accepts('/blog*', '/news')).toBe(false);
		expect(accepts('/_/*', '/news')).toBe(false);
		expect(accepts('/[slug]/*', '/news')).toBe(false);
		expect(accepts('/blog/*', '/news/[slug]')).toBe(false);
	});
});

describe('redirects for a path with parameters', () => {
	const redirects = [
		{ from: '/?p=1', to: '/one' },
		{ from: '/?lang=pl&p=1', to: '/jeden' },
		{ from: '/index.php?id=5', to: '/five' }
	];
	const resolve = (address: string) => findRedirects(address, redirects).map(fillTarget)[0]?.href;

	it('needs all of them, in any order and with others', () => {
		expect(resolve('/?p=1')).toBe('/one');
		expect(resolve('/?utm=x&p=1')).toBe('/one');
		expect(resolve('/?p=1&lang=pl')).toBe('/jeden');
		expect(resolve('/index.php?id=5')).toBe('/five');
		for (const other of ['/', '/?p=2', '/?p=11', '/x?p=1', '/index.php']) {
			expect(resolve(other)).toBeUndefined();
		}
	});

	it('is saved in one way', () => {
		const parse = (from: string) => v.safeParse(saveRedirectSchema, { from, to: '/a' });
		expect(parse('?p=1').output).toMatchObject({ from: '/?p=1' });
		expect(parse('/old/?p=1&a=2').output).toMatchObject({ from: '/old?a=2&p=1' });
		expect(parse('/old?').success).toBe(false);
		expect(parse('/old?p=1#x').success).toBe(false);
		expect(parse('/_/admin?p=1').success).toBe(false);
	});

	it('finds loops', () => {
		expect(isLoop({ from: '/?p=1', to: '/?p=1&x=2' }, [])).toBe(true);
		expect(isLoop({ from: '/?p=1', to: '/' }, [])).toBe(false);
		expect(isLoop({ from: '/?p=1', to: '/b' }, [{ from: '/b', to: '/?p=1' }])).toBe(true);
	});
});
