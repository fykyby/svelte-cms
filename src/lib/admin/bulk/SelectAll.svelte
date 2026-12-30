<script lang="ts">
	import { Checkbox, Table } from '@fykyby/svelte-ui';
	import type { Selection } from './selection.svelte.js';

	/** The heading above the checkboxes of a table. */
	let { selection }: { selection: Selection<{ id: string }> } = $props();
</script>

<Table.Head class="w-0">
	<Checkbox.Root
		aria-label="Select all on this page"
		bind:checked={() => selection.isAll, (selected) => selection.setAll(selected)}
		indeterminate={selection.rows.length > 0 && !selection.isAll}
	/>
</Table.Head>
