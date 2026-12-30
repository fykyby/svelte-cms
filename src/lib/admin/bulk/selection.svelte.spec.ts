import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';
import { Selection } from './selection.svelte.js';

const rows = ['a', 'b', 'c'].map((id) => ({ id }));

function create() {
	let shown = $state.raw(rows);
	let list = $state.raw({ page: 1 });
	const selection = new Selection(
		() => shown,
		() => list
	);
	return {
		selection,
		ids: () => selection.rows.map(({ id }) => id),
		show: (next: typeof rows) => (shown = next),
		open: (page: number) => (list = { page })
	};
}

/** Selections belong to a component, whose effects keep them. */
function inEffect(test: () => void) {
	const stop = $effect.root(() => {
		$effect(test);
	});
	flushSync();
	stop();
}

describe('Selection', () => {
	it('keeps the order of the table', () => {
		inEffect(() => {
			const { selection, ids } = create();
			selection.set({ id: 'c' }, true);
			selection.set({ id: 'a' }, true);
			expect(ids()).toEqual(['a', 'c']);
			expect(selection.isAll).toBe(false);
			selection.set({ id: 'c' }, false);
			expect(ids()).toEqual(['a']);
		});
		expect.assertions(3);
	});

	it('selects all rows, or none', () => {
		inEffect(() => {
			const { selection, ids } = create();
			selection.setAll(true);
			expect(ids()).toEqual(['a', 'b', 'c']);
			expect(selection.isAll).toBe(true);
			selection.setAll(false);
			expect(ids()).toEqual([]);
			expect(selection.isAll).toBe(false);
		});
		expect.assertions(4);
	});

	it('leaves out rows that are gone', () => {
		inEffect(() => {
			const { selection, ids, show } = create();
			selection.setAll(true);
			show(rows.slice(1));
			expect(ids()).toEqual(['b', 'c']);
		});
		expect.assertions(1);
	});

	it('starts again when another part of the list opens', () => {
		inEffect(() => {
			const { selection, ids, open } = create();
			selection.setAll(true);
			open(2);
			expect(ids()).toEqual([]);
			open(1);
			expect(ids()).toEqual([]);
		});
		expect.assertions(2);
	});
});
