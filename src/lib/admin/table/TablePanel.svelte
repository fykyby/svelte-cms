<script lang="ts">
	import { Table } from '@fykyby/svelte-ui';
	import type { Snippet } from 'svelte';
	import { afterNavigate } from '$app/navigation';

	/**
	 * The table of an `AdminPage` with `fill`. If it is too long, its rows scroll below the headings, so
	 * that the buttons and pages of the list stay in view. It keeps room for a few rows: in a window that
	 * is too low for that, the page scrolls as well.
	 */
	let { children }: { children: Snippet } = $props();

	let table = $state<HTMLElement | null>(null);

	// Another page or order of the list starts at the top.
	afterNavigate(() => table?.parentElement?.scrollTo(0, 0));
</script>

<div class="flex flex-col cms-fill:min-h-64 cms-fill:flex-1 cms-fill:basis-0">
	<!-- The kit's container around the table is what scrolls, as it already does sideways. -->
	<div
		class={[
			'flex min-h-0 flex-col overflow-hidden rounded-card glass',
			'*:data-[slot=table-container]:min-h-0 cms-fill:*:data-[slot=table-container]:overscroll-contain',
			'**:data-[slot=table-header]:sticky **:data-[slot=table-header]:top-0 **:data-[slot=table-header]:z-10',
			'**:data-[slot=table-header]:glass **:data-[slot=table-header]:glass-docked',
			// The border of their row scrolls away. A line on the header itself would change the height of
			// the first row.
			'**:data-[slot=table-head]:relative **:data-[slot=table-head]:after:absolute **:data-[slot=table-head]:after:inset-x-0 **:data-[slot=table-head]:after:-bottom-px **:data-[slot=table-head]:after:border-b **:data-[slot=table-head]:after:border-border'
		]}
	>
		<Table.Root bind:ref={table}>{@render children()}</Table.Root>
	</div>
</div>
