<script lang="ts">
	import { Button, DropdownMenu, Link, Table } from '@fykyby/svelte-ui';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import GlobeOffIcon from '@lucide/svelte/icons/globe-off';
	import LinkIcon from '@lucide/svelte/icons/link';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import type { ItemSummary } from '../../core/collections.js';
	import type { ListQuery } from '../../core/pagination.js';
	import { itemEditorPath } from '../../core/paths.js';
	import VisitItem from '../pages/VisitItem.svelte';
	import StatusBadge from '../StatusBadge.svelte';

	interface Props {
		item: ItemSummary;
		collection: string;
		/** What the list shows, for the way back from the editor. */
		list: ListQuery;
		onmove: () => void;
		onpublish: () => void;
		onunpublish: () => void;
		ondelete: () => void;
	}

	let { item, collection, list, onmove, onpublish, onunpublish, ondelete }: Props = $props();
</script>

<Table.Row>
	<!-- `max-w-0` lets a long title be cut off instead of widening the table. -->
	<Table.Cell class="w-full max-w-0">
		<Link.Root
			href={itemEditorPath(collection, item.id, list)}
			variant="subtle"
			class="block truncate font-medium"
		>
			{item.title}
		</Link.Root>
		<!-- Small screens have no room for the other columns. -->
		<div class="mt-2 sm:hidden"><StatusBadge status={item.status} /></div>
	</Table.Cell>
	<Table.Cell class="max-sm:hidden">
		<div class="max-w-64 truncate text-muted-foreground">{item.slug}</div>
	</Table.Cell>
	<Table.Cell class="max-sm:hidden"><StatusBadge status={item.status} /></Table.Cell>
	<Table.Cell>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button.Root {...props} variant="ghost" size="icon" aria-label="Actions for {item.title}">
						<EllipsisIcon />
					</Button.Root>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="w-48">
				{#if item.status !== 'draft' && item.path}<VisitItem path={item.path} />{/if}
				<DropdownMenu.Item onSelect={onmove}><LinkIcon /> Change slug</DropdownMenu.Item>
				{#if item.status !== 'published'}
					<DropdownMenu.Item onSelect={onpublish}><GlobeIcon /> Publish</DropdownMenu.Item>
				{/if}
				{#if item.status !== 'draft'}
					<DropdownMenu.Item onSelect={onunpublish}><GlobeOffIcon /> Unpublish</DropdownMenu.Item>
				{/if}
				<DropdownMenu.Separator />
				<DropdownMenu.Item variant="destructive" onSelect={ondelete}>
					<TrashIcon /> Delete
				</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</Table.Cell>
</Table.Row>
