<script lang="ts">
	import { Button, DropdownMenu, Link, Table } from '@fykyby/svelte-ui';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { m } from '../../paraglide/messages.js';
	import { sharedBlockPath } from '../../core/paths.js';
	import type { SharedBlockSummary } from '../../core/shared-blocks.js';
	import { getSharedBlockDraft } from '../../remote/admin-shared-blocks.remote.js';
	import { getAccess } from '../access.js';
	import PreviewItem from '../preview/PreviewItem.svelte';
	import SelectRow from '../bulk/SelectRow.svelte';
	import StatusBadge from '../StatusBadge.svelte';

	interface Props {
		block: SharedBlockSummary;
		/** What kind of block it is. */
		type: string;
		selected: boolean;
		/** Left out if the role can do nothing with several rows. */
		onselect?: (selected: boolean) => void;
		onduplicate: () => void;
		onrename: () => void;
		ondelete: () => void;
	}

	let { block, type, selected, onselect, onduplicate, onrename, ondelete }: Props = $props();

	const access = getAccess();
</script>

<Table.Row data-state={selected && 'selected'}>
	<SelectRow name={block.name} {selected} {onselect} />
	<!-- `max-w-0` lets a long name be cut off instead of widening the table. -->
	<Table.Cell class="w-full max-w-0">
		<Link.Root href={sharedBlockPath(block.id)} variant="subtle" class="block truncate font-medium">
			{block.name}
		</Link.Root>
		<!-- Small screens have no room for the columns. -->
		<div class="mt-2 sm:hidden"><StatusBadge status={block.status} /></div>
	</Table.Cell>
	<Table.Cell class="max-sm:hidden">{type}</Table.Cell>
	<Table.Cell class="text-right tabular-nums max-sm:hidden">{block.pages}</Table.Cell>
	<Table.Cell class="max-sm:hidden"><StatusBadge status={block.status} /></Table.Cell>
	<Table.Cell>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button.Root
						{...props}
						variant="ghost"
						size="icon"
						aria-label={m.actions_for({ path: block.name })}
					>
						<EllipsisIcon />
					</Button.Root>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="w-48">
				<PreviewItem draft={getSharedBlockDraft(block.id)} />
				{#if access.can('shared-blocks.edit')}
					<DropdownMenu.Item onSelect={onduplicate}>
						<CopyIcon />
						{m.duplicate_label()}
					</DropdownMenu.Item>
					<DropdownMenu.Item onSelect={onrename}><PencilIcon /> {m.rename()}</DropdownMenu.Item>
				{/if}
				{#if access.can('shared-blocks.delete')}
					<DropdownMenu.Separator />
					<DropdownMenu.Item variant="destructive" onSelect={ondelete}>
						<TrashIcon />
						{m.delete_()}
					</DropdownMenu.Item>
				{/if}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</Table.Cell>
</Table.Row>
