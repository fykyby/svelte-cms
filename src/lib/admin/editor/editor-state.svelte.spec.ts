import type { Component } from 'svelte';
import { describe, expect, it } from 'vitest';
import { block, defineConfig } from '../../core/config.js';
import { isShared } from '../../core/content.js';
import { defineBlock, defineCollection } from '../../core/definitions.js';
import { array, select, text } from '../../core/fields.js';
import { EditorState } from './editor-state.svelte.js';

const hero = defineBlock({
	name: 'hero',
	label: 'Hero',
	fields: {
		title: text({ required: true }),
		note: text(),
		buttons: array({ label: text({ required: true }) })
	},
	settings: { spaceBelow: select(['normal', 'none']) }
});
const Empty = (() => ({})) as unknown as Component<Record<string, unknown>>;
const config = defineConfig({ blocks: [block(hero, Empty)], layouts: [] });

const saved = (id: string, data: Record<string, unknown> = { title: id }, type = 'hero') => ({
	id,
	type,
	version: 1,
	data
});
const posts = defineCollection({
	name: 'posts',
	label: 'Posts',
	fields: { title: text(), summary: text() }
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
		editor.markSaved(sent, 2);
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

	it('adds a copy below a block, which can change on its own', () => {
		const editor = new EditorState(config, [
			{
				...saved('a', { title: 'a', buttons: [{ label: 'One' }] }),
				settings: { spaceBelow: 'none' }
			},
			{ id: 'b', shared: 'shared-1' }
		]);

		editor.duplicate(0);
		expect(editor.index).toBe(1);
		const copy = own(editor, 1);
		expect(copy).toEqual({ ...own(editor, 0), id: copy.id });
		expect(new Set(ids(editor)).size).toBe(3);

		copy.data.buttons = [];
		copy.settings.spaceBelow = 'normal';
		expect(own(editor, 0)).toMatchObject({
			data: { buttons: [{ label: 'One' }] },
			settings: { spaceBelow: 'none' }
		});

		editor.duplicate(2);
		expect(editor.index).toBe(3);
		expect(editor.blocks[3]).toMatchObject({ shared: 'shared-1' });
		expect(ids(editor)[3]).not.toBe('b');
	});

	it('keeps the settings of a place when its block is shared or detached', () => {
		const editor = new EditorState(config, [saved('a')]);
		const settings = { spaceBelow: 'none' };

		editor.changeSettings('a', settings);
		expect(editor.unsaved).toBe(true);
		expect(JSON.parse(editor.content)).toMatchObject([{ type: 'hero', settings }]);

		editor.share('a', 'shared-1');
		expect(JSON.parse(editor.content)).toEqual([{ id: 'a', shared: 'shared-1', settings }]);

		editor.detach('a', 'hero', { title: 'Copied' });
		expect(own(editor, 0).settings).toEqual(settings);

		editor.changeSettings('a', {});
		expect(editor.content).not.toContain('settings');
	});

	it('ignores settings that are the default or no longer exist', () => {
		const settings = { spaceBelow: 'normal', gone: 1 };
		const editor = new EditorState(config, [{ ...saved('a'), settings }]);

		expect(own(editor, 0).settings).toEqual({});
		expect(editor.unsaved).toBe(false);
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
			data: { title: 'Copied', note: '', buttons: [] },
			connections: {},
			settings: {}
		});

		editor.addShared('shared-1');
		expect(editor.index).toBe(2);
	});
});

it('keeps the open block when the order changes, also if nobody selected it', () => {
	const editor = new EditorState(config, [saved('a'), saved('b')]);
	editor.blocks = editor.blocks.toReversed();
	expect(ids(editor)).toEqual(['b', 'a']);
	expect(editor.index).toBe(1);

	editor.restore({ revision: 2, content: [saved('c'), saved('d')] });
	editor.blocks = editor.blocks.toReversed();
	expect(editor.blocks[editor.index]?.id).toBe('c');
});

it('goes back to what is saved, without what was changed', () => {
	const editor = new EditorState(config, [saved('a'), saved('b')]);
	editor.select('b');
	own(editor, 1).data.title = 'Changed';
	editor.add(hero);

	editor.restore({ revision: 3, content: [saved('b', { title: 'Live' })] });
	expect(ids(editor)).toEqual(['b']);
	expect(own(editor, 0).data.title).toBe('Live');
	expect([editor.unsaved, editor.revision, editor.merges]).toEqual([false, 3, 1]);
});

describe('connections', () => {
	it('connects a new block by name, and keeps what was typed', () => {
		const editor = new EditorState(config, [], posts);
		editor.add(hero);
		const added = own(editor, 0);
		expect(added.connections).toEqual({ title: { from: 'title' } });
		expect(editor.issues).toEqual({});

		added.data.title = 'Typed';
		expect(editor.content).not.toContain('Typed');
		added.connections = {};
		expect(editor.content).toContain('Typed');

		added.data.title = '';
		expect(editor.issues[added.id]).toHaveProperty('title');
	});

	it('connects nothing on other pages', () => {
		const editor = new EditorState(config, []);
		editor.add(hero);
		expect(own(editor, 0).connections).toEqual({});
	});

	it('combines blocks that someone else saved with those that changed here', () => {
		const editor = new EditorState(config, [saved('a'), saved('b')]);
		own(editor, 0).data.title = 'Mine';
		editor.add(hero);

		const conflicts = editor.merge({
			revision: 5,
			content: [saved('a'), saved('b', { title: 'Theirs' }), saved('c')]
		});
		expect(conflicts).toEqual({ blocks: [], order: false });
		expect(editor.revision).toBe(5);
		expect(editor.unsaved).toBe(true);
		expect(editor.blocks.map((block) => !isShared(block) && block.data.title)).toEqual([
			'Mine',
			'Theirs',
			'',
			'c'
		]);
	});

	it('changes nothing until it is clear which version of a block to keep', () => {
		const editor = new EditorState(config, [saved('a'), saved('b')]);
		own(editor, 0).data.title = 'Mine';
		const before = editor.content;
		const newer = { revision: 5, content: [saved('a', { title: 'Theirs' }), saved('b')] };

		expect(editor.merge(newer).blocks.map(({ key }) => key)).toEqual(['a']);
		expect(editor.content).toBe(before);
		expect(editor.revision).toBe(1);

		editor.merge(newer, { a: 'theirs' });
		expect(own(editor, 0).data.title).toBe('Theirs');
		expect(editor.unsaved).toBe(false);
	});

	it('has nothing left to save if the same was saved already', () => {
		const editor = new EditorState(config, [saved('a')]);
		own(editor, 0).data = { title: 'Same', note: 'N', buttons: [] };

		// The database doesn't keep the order of the keys.
		editor.merge({ revision: 2, content: [saved('a', { note: 'N', title: 'Same' })] });
		expect(editor.unsaved).toBe(false);
	});
});
