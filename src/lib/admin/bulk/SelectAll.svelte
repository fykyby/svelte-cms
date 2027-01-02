<script lang="ts">
	import { Table } from '@fykyby/svelte-ui';
	import SelectAllCheckbox from './SelectAllCheckbox.svelte';
	import type { Selection } from './selection.svelte.js';

	/** The heading above the checkboxes of a table. */
	let { selection }: { selection: Selection<{ id: string }> } = $props();
</script>

<Table.Head class="w-0">
	<SelectAllCheckbox {selection} />
</Table.Head>
