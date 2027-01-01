import type { Component } from 'svelte';
import { describe, expect, it } from 'vitest';
import { defineConfig, layout } from './config.js';
import { defineLayout } from './definitions.js';
import { text } from './fields.js';
import { getFullTitle, nameSome, readSeoQuery, shorten, writeSeoQuery } from './seo.js';

describe('shorten', () => {
	it('cuts between words, and only what is too long', () => {
		expect(shorten('Short enough', 12)).toBe('Short enough');
		expect(shorten('Cut between two words', 14)).toBe('Cut between …');
		expect(shorten('Cut between two words', 11)).toBe('Cut between …');
		expect(shorten('Unbreakable', 5)).toBe('Unbre …');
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
