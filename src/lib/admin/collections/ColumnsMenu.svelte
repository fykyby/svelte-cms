<script lang="ts">
	import { Button, DropdownMenu } from '@fykyby/svelte-ui';
	import ColumnsIcon from '@lucide/svelte/icons/columns-3';
	import { m } from '../../paraglide/messages.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { findColumns, getColumnLabel } from '../../core/item-lists.js';

	interface Props {
		collection: CollectionDefinition;
		/** The keys of those that are shown. */
		columns: string[];
		onchange: (columns: string[]) => void;
	}

	let { collection, columns, onchange }: Props = $props();

	const all = $derived(findColumns(collection));

	const toggle = (key: string, shown: boolean) =>
		onchange(all.filter((other) => (other === key ? shown : columns.includes(other))));
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button.Root {...props} variant="outline" size="sm">
				<ColumnsIcon data-icon="inline-start" />
				{m.columns()}
			</Button.Root>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="end" class="w-56">
		{#each all as key (key)}
			<DropdownMenu.CheckboxItem
				closeOnSelect={false}
				bind:checked={() => columns.includes(key), (shown) => toggle(key, shown)}
			>
				<span class="truncate">{getColumnLabel(collection, key)}</span>
			</DropdownMenu.CheckboxItem>
		{/each}
	</DropdownMenu.Content>
</DropdownMenu.Root>
