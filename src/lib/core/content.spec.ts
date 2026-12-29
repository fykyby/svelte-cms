import type { Component } from 'svelte';
import { describe, expect, it } from 'vitest';
import { block, defineConfig, layout } from './config.js';
import { ContentError, readPage, validateLayout, validatePage } from './content.js';
import { defineBlock, defineLayout, type BlockProps } from './definitions.js';
import { text } from './fields.js';
import { isReservedPath, normalizePath } from './paths.js';

const hero = defineBlock({
	name: 'hero',
	label: 'Hero',
	version: 2,
	fields: { title: text({ required: true }), note: text() }
});
const main = defineLayout({ name: 'main', label: 'Main', fields: { siteName: text() } });

const Hero = (() => ({})) as unknown as Component<BlockProps<typeof hero>>;
const Main = (() => ({})) as unknown as Component;
const config = defineConfig({ blocks: [block(hero, Hero)], layouts: [layout(main, Main)] });

const page = (blocks: { id?: string; type: string; data: Record<string, unknown> }[]) => ({
	title: 'Home',
	layout: 'main',
	blocks
});

describe('defineConfig', () => {
	it('refuses two blocks with the same name', () => {
		const twice = [block(hero, Hero), block(hero, Hero)];
		expect(() => defineConfig({ blocks: twice, layouts: [] })).toThrow('two blocks');
	});

	it('refuses a component that needs a prop the block does not have', () => {
		const Other = (() => ({})) as unknown as Component<{ missing: number }>;
		// @ts-expect-error `missing` is not one of the fields
		expect(block(hero, Other).definition).toBe(hero);
	});
});

describe('validatePage', () => {
	it('gives blocks an id and the version of their definition', () => {
		const [stored] = validatePage(config, page([{ type: 'hero', data: { title: 'Hi' } }])).blocks;

		expect(stored).toMatchObject({ type: 'hero', version: 2, data: { title: 'Hi', note: '' } });
		expect(stored?.id).toBeTruthy();
	});

	it('keeps an existing id', () => {
		const input = page([{ id: 'a', type: 'hero', data: { title: 'Hi' } }]);
		expect(validatePage(config, input).blocks[0]?.id).toBe('a');
	});

	it('keeps a saved block that is no longer in the config', () => {
		const gone = { id: 'a', type: 'gone', version: 3, data: { title: 'Old' } };
		const input = page([{ id: 'a', type: 'gone', data: { title: 'Changed' } }]);

		expect(validatePage(config, input, [gone]).blocks).toEqual([gone]);
		expect(() => validatePage(config, input, [{ ...gone, id: 'b' }])).toThrow('no block named');
	});

	it('says which block and field is wrong', () => {
		expect(() => validatePage(config, page([{ type: 'hero', data: { title: '' } }]))).toThrow(
			'Block 1 (hero) is not valid. title: This field is required'
		);
	});

	it('refuses unknown blocks, unknown layouts, empty titles and repeated ids', () => {
		const repeated = { id: 'a', type: 'hero', data: { title: 'Hi' } };

		for (const input of [
			page([{ type: 'gone', data: {} }]),
			{ ...page([]), layout: 'gone' },
			{ ...page([]), title: ' ' },
			page([repeated, repeated])
		]) {
			expect(() => validatePage(config, input)).toThrow(ContentError);
		}
	});
});

describe('validateLayout', () => {
	it('fills in defaults and refuses unknown layouts', () => {
		expect(validateLayout(config, 'main', {})).toEqual({ version: 1, data: { siteName: '' } });
		expect(() => validateLayout(config, 'gone', {})).toThrow(ContentError);
	});
});

describe('readPage', () => {
	const stored = (type: string, data: Record<string, unknown>) => ({
		id: type,
		type,
		version: 1,
		data
	});

	it('skips unknown blocks and fills in missing fields', () => {
		const saved = page([]);
		const result = readPage(
			config,
			{ ...saved, blocks: [stored('gone', {}), stored('hero', { title: 'Hi', old: 1 })] },
			undefined
		);

		expect(result).toEqual({
			title: 'Home',
			description: '',
			layout: { name: 'main', data: { siteName: '' } },
			blocks: [{ id: 'hero', type: 'hero', data: { title: 'Hi', note: '' } }]
		});
	});

	it('survives a layout that was removed', () => {
		const saved = { ...page([]), layout: 'gone', blocks: [] };
		expect(readPage(config, saved, undefined).layout).toEqual({ name: 'gone', data: {} });
	});
});

describe('normalizePath', () => {
	it.each([
		['', '/'],
		['/', '/'],
		['about', '/about'],
		['/about/', '/about'],
		['blog//post', '/blog/post']
	])('turns "%s" into "%s"', (input, expected) => {
		expect(normalizePath(input)).toBe(expected);
	});
});

describe('isReservedPath', () => {
	it.each(['/_', '_/admin', '/_app/x', '//_/admin'])('reserves "%s"', (path) => {
		expect(isReservedPath(path)).toBe(true);
	});

	it.each(['/', '/about', '/about/_team'])('leaves "%s" to pages', (path) => {
		expect(isReservedPath(path)).toBe(false);
	});
});
