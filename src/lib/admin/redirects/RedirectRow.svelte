<script lang="ts">
	import { Button, DropdownMenu, Table } from '@fykyby/svelte-ui';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { REDIRECT_LABELS, type RedirectSummary } from '../../core/redirects.js';
	import SelectRow from '../bulk/SelectRow.svelte';

	interface Props {
		redirect: RedirectSummary;
		selected: boolean;
		onselect: (selected: boolean) => void;
		onedit: () => void;
		ondelete: () => void;
	}

	let { redirect, selected, onselect, onedit, ondelete }: Props = $props();
</script>

<Table.Row data-state={selected && 'selected'}>
	<SelectRow name={redirect.from} {selected} {onselect} />
	<!-- `max-w-0` lets a long path be cut off instead of widening the table. -->
	<Table.Cell class="w-full max-w-0 sm:w-1/2">
		<div class="truncate font-medium">{redirect.from}</div>
		<!-- Small screens have no room for the column. -->
		<div class="truncate text-muted-foreground sm:hidden">
			{#if redirect.to === null}
				gone for good
			{:else}
				{redirect.type === 'temporary' ? 'temporarily to' : 'to'}
				{redirect.to}
			{/if}
		</div>
		{#if redirect.unused}
			<div class="text-footnote whitespace-normal text-muted-foreground">
				Not in use: there is a live page at this path.
			</div>
		{/if}
	</Table.Cell>
	<Table.Cell class="w-1/2 max-w-0 max-sm:hidden">
		<div class="truncate">{redirect.to ?? '–'}</div>
	</Table.Cell>
	<Table.Cell class="max-sm:hidden">
		{REDIRECT_LABELS[redirect.type]}
	</Table.Cell>
	<Table.Cell>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button.Root
						{...props}
						variant="ghost"
						size="icon"
						aria-label="Actions for {redirect.from}"
					>
						<EllipsisIcon />
					</Button.Root>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="w-48">
				<DropdownMenu.Item onSelect={onedit}><PencilIcon /> Edit</DropdownMenu.Item>
				<DropdownMenu.Separator />
				<DropdownMenu.Item variant="destructive" onSelect={ondelete}>
					<TrashIcon /> Delete
				</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</Table.Cell>
</Table.Row>
