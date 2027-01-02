<script lang="ts">
	import { Checkbox } from '@fykyby/svelte-ui';
	import type { Selection } from './selection.svelte.js';

	/** Selects everything that a list shows now, or nothing. */
	let { selection }: { selection: Selection<{ id: string }> } = $props();
</script>

<Checkbox.Root
	aria-label="Select all on this page"
	bind:checked={() => selection.isAll, (selected) => selection.setAll(selected)}
	indeterminate={selection.rows.length > 0 && !selection.isAll}
/>
