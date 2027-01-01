import type { Component } from 'svelte';
import { describe, expect, it } from 'vitest';
import { defineConfig, layout } from './config.js';
import { defineLayout } from './definitions.js';
import { text } from './fields.js';
import { getFullTitle, nameOthers, nameSome, readSeoQuery, shorten, writeSeoQuery } from './seo.js';

describe('shorten', () => {
	it('cuts between words, and only what is too long', () => {
		expect(shorten('Short enough', 12)).toBe('Short enough');
		expect(shorten('Cut between two words', 14)).toBe('Cut between …');
		expect(shorten('Cut between two words', 11)).toBe('Cut between …');
		expect(shorten('Unbreakable', 5)).toBe('Unbre …');
	});
});

describe('nameOthers', () => {
	it('names the first ones without the one that asks', () => {
		const names = new Set(['/a', '/b', '/c', '/d', '/e']);
		expect(nameOthers(names, '/b')).toBe('/a, /c, /d and 1 more');
		expect(nameOthers(names, '/e')).toBe('/a, /b, /c and 1 more');
		expect(nameOthers(names, '/other')).toBe('/a, /b, /c and 2 more');
		expect(nameOthers(new Set(['/a', '/b']), '/a')).toBe('/b');
		expect(nameOthers(new Set(['/a']), '/a')).toBe('');
		expect(nameOthers(new Set(), '/a')).toBe('');
	});

	it('only looks at the first ones', () => {
		const names = new Set(Array.from({ length: 1000 }, (_, index) => `/${index}`));
		let seen = 0;
		const counted = new Proxy(names, {
			get(target, key) {
				if (key === 'size') return target.size;
				if (key !== Symbol.iterator) return target.has.bind(target);
				return function* () {
					for (const name of target) {
						seen++;
						yield name;
					}
				};
			}
		});
		expect(nameOthers(counted, '/0')).toBe('/1, /2, /3 and 996 more');
		expect(seen).toBeLessThan(10);
	});
});

describe('nameSome', () => {
	it('counts the ones that it leaves out', () => {
		expect(nameSome(['/a', '/b'])).toBe('/a, /b');
		expect(nameSome(['/a', '/b', '/c', '/d', '/e'])).toBe('/a, /b, /c and 2 more');
	});
});

describe('readSeoQuery', () => {
	const read = (query: string) => readSeoQuery(new URL(`http://localhost/${query}`));

	it('reads what writeSeoQuery writes', () => {
		for (const query of [
			'',
			'?problem=links',
			'?problem=headings',
			'?problem=alt&page=3',
			'?page=2'
		]) {
			expect(writeSeoQuery(read(query))).toBe(query);
			const drafts = writeSeoQuery({ ...read(query), drafts: true });
			expect(read(drafts)).toEqual({ ...read(query), drafts: true });
		}
	});

	it('ignores what it does not know', () => {
		expect(read('?problem=other&page=x')).toEqual({ page: 1 });
	});
});

describe('getFullTitle', () => {
	const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
	const main = defineLayout({
		name: 'main',
		label: 'Main',
		fields: { site: text() },
		title: (title, { site }) => {
			if (!site) throw new Error('There is no name');
			return `${title} - ${site}`;
		}
	});
	const config = defineConfig({ blocks: [], layouts: [layout(main, component)] });

	it('writes it like the layout, unless that fails', () => {
		expect(getFullTitle(config, 'main', { site: 'Site' }, 'About')).toBe('About - Site');
		expect(getFullTitle(config, 'main', undefined, 'About')).toBe('About');
		expect(getFullTitle(config, 'gone', undefined, 'About')).toBe('About');
	});
});
