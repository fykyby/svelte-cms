<script lang="ts">
	import GripVerticalIcon from '@lucide/svelte/icons/grip-vertical';
	import type { Sortable } from './sortable.svelte.js';

	interface Props {
		sortable: Sortable;
		index: number;
		count: number;
		/** What it moves, for screen readers. */
		label: string;
	}

	let { sortable, index, count, label }: Props = $props();

	const hint = 'Drag, or use the arrow keys, to reorder';
</script>

<!-- `touch-none`: on touch screens, dragging the handle must not scroll the page. -->
<button
	type="button"
	aria-label="Move {label}, {index + 1} of {count}"
	title={hint}
	class="flex h-10 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-control text-muted-foreground focus-ring transition-colors duration-200 ease-glass select-none hover:text-foreground active:cursor-grabbing"
	onpointerdown={(event) => sortable.start(event, index)}
	onkeydown={(event) => {
		if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
		event.preventDefault();
		void sortable.step(event.currentTarget, index, event.key === 'ArrowUp' ? -1 : 1);
	}}
>
	<GripVerticalIcon class="size-4" />
</button>
