import type { Component } from 'svelte';
import { describe, expect, it } from 'vitest';
import { block, defineConfig, layout } from './config.js';
import {
	ContentError,
	findSharedIds,
	insertShared,
	readDraftBlocks,
	readDraftLayout,
	readDraftShared,
	readPage,
	validateDraft,
	validateLayout,
	validatePage,
	validateShared
} from './content.js';
import { defineBlock, defineLayout, type BlockProps } from './definitions.js';
import { link, text } from './fields.js';
import { isReservedPath, normalizePath } from './paths.js';

const hero = defineBlock({
	name: 'hero',
	label: 'Hero',
	migrations: { 2: {} },
	fields: { title: text({ required: true }), note: text(), href: link() }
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

		expect(stored).toMatchObject({
			type: 'hero',
			version: 2,
			data: { title: 'Hi', note: '', href: '' }
		});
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
			'Block 1 (Hero) is not valid. title: This field is required'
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

describe('drafts', () => {
	const stored = (data: Record<string, unknown>, type = 'hero') => ({
		id: 'a',
		type,
		version: 1,
		data
	});

	it('can have mistakes, but no values of another type', () => {
		const data = { title: '', note: 5, href: 'example.com', unknown: 1 };
		expect(readDraftBlocks(config, [stored(data)])).toEqual([
			{ id: 'a', type: 'hero', version: 2, data: { title: '', note: '', href: 'example.com' } }
		]);
	});

	it('keep blocks that are gone, and refuse new ones and repeated ids', () => {
		const gone = stored({ title: 'Old' }, 'gone');
		expect(readDraftBlocks(config, [gone], [gone])).toEqual([gone]);
		expect(() => readDraftBlocks(config, [gone])).toThrow('no block named');
		const twice = [stored({}), stored({})];
		expect(() => readDraftBlocks(config, twice)).toThrow('same id');
	});

	it('only go live without mistakes', () => {
		const draft = (data: Record<string, unknown>) => ({ ...page([]), blocks: [stored(data)] });

		expect(() => validateDraft(config, draft({ title: '' }))).toThrow('This field is required');
		expect(() => validateDraft(config, draft({ title: 'Hi', href: 'javascript:x' }))).toThrow(
			'not allowed'
		);
		// Saved before the definition changed: one field was removed, and two were added.
		const { blocks } = validateDraft(config, draft({ title: 'Hi', removed: 1 }));
		expect(blocks[0]).toMatchObject({ version: 2, data: { title: 'Hi', note: '', href: '' } });
	});
});

describe('shared blocks', () => {
	const own = { id: 'a', type: 'hero', version: 2, data: { title: 'Own' } };
	const reference = { id: 'b', shared: 'shared-1' };
	const content = { type: 'hero', version: 2, data: { title: 'Shared' } };

	it('are saved on a page as a reference only', () => {
		const input = [own, { ...reference, data: { title: 'Ignored' } }, { shared: 'shared-1' }];
		const [, second, third] = readDraftBlocks(config, input);
		expect(second).toEqual(reference);
		expect(third).toEqual({ id: expect.any(String) as string, shared: 'shared-1' });
		expect(validateDraft(config, { ...page([]), blocks: [reference] }).blocks).toEqual([reference]);
		expect(findSharedIds(input)).toEqual(['shared-1']);
	});

	it('show their content on the page, and are left out until they are live', () => {
		const stored = { ...page([]), blocks: [own, reference] };
		const complete = insertShared(stored, new Map([['shared-1', content]]));
		expect(readPage(config, complete, undefined).blocks).toMatchObject([
			{ id: 'a', data: { title: 'Own' } },
			{ id: 'b', data: { title: 'Shared', note: '' } }
		]);
		expect(insertShared(stored, new Map()).blocks).toEqual([own]);
	});

	it('can be saved with mistakes, but not published', () => {
		const draft = readDraftShared(config, 'hero', { title: '', unknown: 1 });
		expect(draft).toEqual({ type: 'hero', version: 2, data: { title: '', note: '', href: '' } });
		expect(() => validateShared(config, 'News', draft)).toThrow('Shared block “News” is not valid');
		expect(() => readDraftShared(config, 'gone', {})).toThrow('no block named');
	});
});

describe('layouts', () => {
	const strict = defineLayout({
		name: 'strict',
		label: 'Strict',
		migrations: { 2: {}, 3: {} },
		fields: { siteName: text({ required: true }), href: link() }
	});
	const config = defineConfig({ blocks: [], layouts: [layout(strict, Main)] });

	it('can be saved with mistakes, but not published', () => {
		const draft = readDraftLayout(config, 'strict', { href: 'example.com', unknown: 1 });
		expect(draft).toEqual({ version: 3, data: { siteName: '', href: 'example.com' } });
		expect(() => validateLayout(config, 'strict', draft)).toThrow('Layout (Strict) is not valid');
	});

	it('can go live when they are older than the config', () => {
		const draft = { version: 1, data: { siteName: 'Site', removed: 1 } };
		expect(validateLayout(config, 'strict', draft)).toEqual({
			version: 3,
			data: { siteName: 'Site', href: '' }
		});
	});

	it('are refused if they are not in the config', () => {
		expect(() => readDraftLayout(config, 'gone', {})).toThrow(ContentError);
		expect(() => validateLayout(config, 'gone', { version: 1, data: {} })).toThrow(ContentError);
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
			index: true,
			layout: { name: 'main', data: { siteName: '' } },
			blocks: [{ id: 'hero', type: 'hero', data: { title: 'Hi', note: '', href: '' } }]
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
	it.each(['/_', '_/admin', '/_app/x', '//_/admin', '/robots.txt', 'sitemap.xml/'])(
		'reserves "%s"',
		(path) => {
			expect(isReservedPath(path)).toBe(true);
		}
	);

	it.each(['/', '/about', '/about/_team', '/about/robots.txt'])('leaves "%s" to pages', (path) => {
		expect(isReservedPath(path)).toBe(false);
	});
});
