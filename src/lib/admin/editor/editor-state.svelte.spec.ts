import type { Component } from 'svelte';
import { describe, expect, it } from 'vitest';
import { block, defineConfig } from '../../core/config.js';
import { isShared } from '../../core/content.js';
import { defineBlock } from '../../core/definitions.js';
import { array, text } from '../../core/fields.js';
import { EditorState } from './editor-state.svelte.js';

const hero = defineBlock({
	name: 'hero',
	label: 'Hero',
	fields: {
		title: text({ required: true }),
		note: text(),
		buttons: array({ label: text({ required: true }) })
	}
});
const Empty = (() => ({})) as unknown as Component<Record<string, unknown>>;
const config = defineConfig({ blocks: [block(hero, Empty)], layouts: [] });

const saved = (id: string, data: Record<string, unknown> = { title: id }, type = 'hero') => ({
	id,
	type,
	version: 1,
	data
});
const ids = (editor: EditorState) => editor.blocks.map(({ id }) => id);

function own(editor: EditorState, index: number) {
	const block = editor.blocks[index];
	if (!block || isShared(block)) throw new Error('No block with its own content');
	return block;
}

describe('EditorState', () => {
	it('fills in new fields without counting them as a change', () => {
		const editor = new EditorState(config, [saved('a')]);

		expect(own(editor, 0).data).toEqual({ title: 'a', note: '', buttons: [] });
		expect(editor.unsaved).toBe(false);
	});

	it('knows when something is unsaved', () => {
		const editor = new EditorState(config, [saved('a')]);
		const first = own(editor, 0);

		first.data.title = 'Changed';
		expect(editor.unsaved).toBe(true);

		const sent = editor.content;
		first.data.title = 'Changed while saving';
		editor.markSaved(sent);
		expect(editor.unsaved).toBe(true);

		first.data.title = 'Changed';
		expect(editor.unsaved).toBe(false);
	});

	it('selects the next block when the selected one is removed', () => {
		const editor = new EditorState(config, [saved('a'), saved('b'), saved('c'), saved('d')]);
		editor.select('b');

		editor.remove(1);
		expect(ids(editor)).toEqual(['a', 'c', 'd']);
		expect(editor.index).toBe(1);

		editor.remove(0);
		expect(ids(editor)).toEqual(['c', 'd']);
		expect(editor.index).toBe(0);

		editor.select('d');
		editor.remove(1);
		expect(editor.index).toBe(0);
		editor.remove(0);
		expect(ids(editor)).toEqual([]);
	});

	it('keeps the selected block when it moves', () => {
		const editor = new EditorState(config, [saved('a'), saved('b')]);
		expect(editor.index).toBe(0);

		editor.select('b');
		editor.blocks.reverse();
		expect(editor.index).toBe(0);

		editor.add(hero);
		expect(editor.index).toBe(2);
	});

	it('finds mistakes, also inside lists, and selects their block', () => {
		const editor = new EditorState(config, [
			saved('a'),
			saved('b', { title: 'b', buttons: [{ label: 'Fine' }, { label: '' }] })
		]);

		expect(editor.issues).toEqual({ b: { 'buttons.1.label': ['This field is required'] } });
		expect(editor.revealIssues()).toBe(true);
		expect(editor.index).toBe(1);
	});

	it('leaves blocks that are no longer in the config alone', () => {
		const editor = new EditorState(config, [saved('a', { anything: 1 }, 'gone')]);

		expect(editor.issues).toEqual({});
		expect(JSON.parse(editor.content)).toEqual([{ id: 'a', type: 'gone', data: { anything: 1 } }]);
	});

	it('shares a block and detaches it, in the same place', () => {
		const editor = new EditorState(config, [saved('a', { title: '' }), saved('b')]);
		expect(Object.keys(editor.issues)).toEqual(['a']);

		editor.share('a', 'shared-1');
		expect(JSON.parse(editor.content)).toMatchObject([
			{ id: 'a', shared: 'shared-1' },
			{ id: 'b', type: 'hero' }
		]);
		// Mistakes in it are up to the editor of the shared block.
		expect(editor.issues).toEqual({});
		expect(editor.unsaved).toBe(true);

		editor.detach('a', 'hero', { title: 'Copied' });
		expect(own(editor, 0)).toEqual({
			id: 'a',
			type: 'hero',
			data: { title: 'Copied', note: '', buttons: [] }
		});

		editor.addShared('shared-1');
		expect(editor.index).toBe(2);
	});
});
