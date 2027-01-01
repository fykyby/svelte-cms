<script lang="ts">
	import { Button, DropdownMenu, Link, Table } from '@fykyby/svelte-ui';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { showDate } from '../../core/admin-dates.js';
	import { uploadListPath } from '../../core/uploads.js';
	import type { VisitorSummary } from '../../core/users.js';

	interface Props {
		visitor: VisitorSummary;
		onremove: () => void;
	}

	let { visitor, onremove }: Props = $props();
</script>

<Table.Row>
	<!-- `max-w-0` lets long text be cut off instead of widening the table. -->
	<Table.Cell class="w-full max-w-0 sm:w-1/2">
		<div class="truncate font-medium">{visitor.name}</div>
		<!-- Small screens have no room for the other columns. -->
		<div class="truncate text-muted-foreground sm:hidden">{visitor.email}</div>
	</Table.Cell>
	<Table.Cell class="w-1/2 max-w-0 max-sm:hidden">
		<div class="truncate">{visitor.email}</div>
	</Table.Cell>
	<Table.Cell class="tabular-nums max-sm:hidden">
		{#if visitor.uploads}
			<Link.Root
				href={uploadListPath(visitor.email)}
				variant="subtle"
				aria-label="Uploads of {visitor.name}: {visitor.uploads}"
			>
				{visitor.uploads}
			</Link.Root>
		{:else}
			0
		{/if}
	</Table.Cell>
	<Table.Cell class="tabular-nums max-sm:hidden">{showDate(visitor.createdAt)}</Table.Cell>
	<Table.Cell>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button.Root
						{...props}
						variant="ghost"
						size="icon"
						aria-label="Actions for {visitor.email}"
					>
						<EllipsisIcon />
					</Button.Root>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="w-52">
				<DropdownMenu.Item variant="destructive" onSelect={onremove}>
					<TrashIcon /> Delete
				</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</Table.Cell>
</Table.Row>
