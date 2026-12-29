import type { Component } from 'svelte';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { block, defineConfig, layout } from './config.js';
import { insertShared, readDraftBlocks, readPage, validateDraft } from './content.js';
import { defineBlock, defineLayout, type BlockProps } from './definitions.js';
import { bool, link, select, text } from './fields.js';

const hero = defineBlock({
	name: 'hero',
	label: 'Hero',
	fields: { title: text() },
	settings: { spaceBelow: select(['normal', 'none']), wide: bool(), anchor: link() }
});
const plain = defineBlock({ name: 'plain', label: 'Plain', fields: { title: text() } });
const Any = (() => ({})) as unknown as Component<Record<string, unknown>>;
const main = defineLayout({ name: 'main', label: 'Main', fields: {} });
const config = defineConfig({
	blocks: [block(hero, Any), block(plain, Any)],
	layouts: [layout(main, () => ({}))]
});

const page = { title: 'Home', description: '', layout: 'main' };
const saved = (settings?: Record<string, unknown>, type = 'hero') => ({
	id: 'a',
	type,
	version: 1,
	data: { title: 'Hi' },
	settings
});
const show = (blocks: Parameters<typeof readPage>[1]['blocks']) =>
	readPage(config, { ...page, blocks }, undefined).blocks[0]?.data;

describe('settings', () => {
	it('give the component a typed prop, only if the block has any', () => {
		expectTypeOf<BlockProps<typeof hero>['settings']['spaceBelow']>().toEqualTypeOf<
			'normal' | 'none'
		>();
		expectTypeOf<BlockProps<typeof plain>>().not.toHaveProperty('settings');
		expect(plain.settings).toEqual({});
	});

	it('are saved without the defaults and unknown ones', () => {
		const [changed] = readDraftBlocks(config, [saved({ spaceBelow: 'none', wide: false, old: 1 })]);
		expect(changed).toHaveProperty('settings', { spaceBelow: 'none' });

		const [same] = readDraftBlocks(config, [saved({ spaceBelow: 'normal' })]);
		expect(same).not.toHaveProperty('settings');
	});

	it('are complete in the component, whatever was saved', () => {
		const defaults = { spaceBelow: 'normal', wide: false, anchor: '' };

		expect(show([saved()])).toEqual({ title: 'Hi', settings: defaults });
		expect(show([saved({ spaceBelow: 'huge' })])).toEqual({ title: 'Hi', settings: defaults });
		expect(show([saved({ wide: true })])).toMatchObject({ settings: { wide: true } });
		expect(show([saved({ wide: true }, 'plain')])).toEqual({ title: 'Hi' });
	});

	it('of a shared block come from the page', () => {
		const settings = { spaceBelow: 'none' };
		const reference = { id: 'a', shared: 'shared-1', settings };
		const shared = new Map([['shared-1', { type: 'hero', version: 1, data: { title: 'Hi' } }]]);

		expect(readDraftBlocks(config, [reference])).toEqual([reference]);
		expect(show(insertShared({ ...page, blocks: [reference] }, shared).blocks)).toMatchObject({
			title: 'Hi',
			settings
		});
	});

	it('are checked before a page goes live', () => {
		const draft = { ...page, blocks: [saved({ anchor: 'example.com' })] };
		expect(() => validateDraft(config, draft, null)).toThrow('Block 1 (Hero)');
	});

	it.each([
		[{ settings: text() }, { wide: bool() }, 'take the place'],
		[{}, { name: text({ required: true }) }, "can't be required"]
	])('refuse what could not work', (fields, settings, message) => {
		expect(() => defineBlock({ name: 'x', label: 'X', fields, settings })).toThrow(message);
	});
});
