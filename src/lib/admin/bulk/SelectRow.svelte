<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import { Checkbox, Table } from '@fykyby/svelte-ui';

	interface Props {
		/** What the row is called. */
		name: string;
		selected: boolean;
		/** Left out if the role can do nothing with several rows. */
		onselect?: (selected: boolean) => void;
	}

	/** The first cell of a row that can be selected. */
	let { name, selected, onselect }: Props = $props();
</script>

{#if onselect}
	<Table.Cell class="w-0">
		<Checkbox.Root aria-label={m.select({ name })} bind:checked={() => selected, onselect} />
	</Table.Cell>
{/if}
