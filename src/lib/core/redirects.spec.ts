import { describe, expect, it } from 'vitest';
import { isLoop, parseTarget } from './redirects.js';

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
