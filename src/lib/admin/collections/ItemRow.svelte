<script lang="ts">
	import { Button, DropdownMenu, Link, Table } from '@fykyby/svelte-ui';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import GlobeOffIcon from '@lucide/svelte/icons/globe-off';
	import LinkIcon from '@lucide/svelte/icons/link';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { m } from '../../paraglide/messages.js';
	import { showDate, showMoment } from '../../core/admin-dates.js';
	import type { ItemRow } from '../../core/collections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { describeColumn, isItemDate, type ItemListQuery } from '../../core/item-lists.js';
	import { itemEditorPath } from '../../core/paths.js';
	import { getEditSlugLabel } from '../../core/slugs.js';
	import { getItemDraft } from '../../remote/admin-collections.remote.js';
	import { getAccess } from '../access.js';
	import VisitItem from '../pages/VisitItem.svelte';
	import PreviewItem from '../preview/PreviewItem.svelte';
	import SelectRow from '../bulk/SelectRow.svelte';
	import StatusBadge from '../StatusBadge.svelte';

	interface Props {
		collection: CollectionDefinition;
		item: ItemRow;
		/** The keys of the columns between the title and the status. */
		columns: string[];
		/** What the list shows, for the way back from the editor. */
		list: ItemListQuery;
		selected: boolean;
		/** Left out if the role can do nothing with several rows. */
		onselect?: (selected: boolean) => void;
		onduplicate: () => void;
		onmove: () => void;
		onpublish: () => void;
		onunpublish: () => void;
		ondelete: () => void;
	}

	let {
		collection,
		item,
		columns,
		list,
		selected,
		onselect,
		onduplicate,
		onmove,
		onpublish,
		onunpublish,
		ondelete
	}: Props = $props();

	const access = getAccess();
	const canEdit = $derived(!collection.readOnly && access.canUseItems(collection, 'edit'));
	const canPublish = $derived(access.canUseItems(collection, 'publish'));
	const canDelete = $derived(access.canUseItems(collection, 'delete'));
	/** A new slug works at once, so it takes more than editing once the item is live. */
	const canMove = $derived(
		canEdit && !collection.private && (canPublish || item.status === 'draft')
	);

	/** A slug and the dates aren't fields. */
	function describe(key: string): string {
		// Without the time, there is room for more columns.
		if (isItemDate(key)) return showDate(item[key]);
		return Object.hasOwn(collection.fields, key)
			? describeColumn(collection.fields[key], item.values[key])
			: item.slug;
	}

	const cells = $derived(
		columns.map((key) => {
			const text = describe(key);
			return { key, text, title: isItemDate(key) ? showMoment(item[key]) : text };
		})
	);
	const created = $derived(showMoment(item.createdAt));
	/** What phones show below the title. Without headings, a slug or a "No" would say nothing. */
	const details = $derived(
		cells
			.filter(({ key, text }) => text && (collection.fields[key]?.kind ?? 'bool') !== 'bool')
			.map(({ text }) => text)
			.join(' · ')
	);
</script>

<Table.Row data-state={selected && 'selected'}>
	<SelectRow name={item.title} {selected} {onselect} />
	<!-- `max-w-0` lets a long title be cut off instead of widening the table. -->
	<Table.Cell class="w-full max-w-0 sm:min-w-48">
		<Link.Root
			href={itemEditorPath(collection.name, item.id, list)}
			variant="subtle"
			class="block truncate font-medium"
		>
			{item.title}
		</Link.Root>
		<!-- Small screens have no room for the other columns. -->
		<div class="mt-2 flex items-center gap-2 sm:hidden">
			{#if !collection.private}<StatusBadge status={item.status} />{/if}
			<span class="truncate text-footnote text-muted-foreground">
				{collection.private ? [created, details].filter(Boolean).join(' · ') : details}
			</span>
		</div>
	</Table.Cell>
	{#each cells as { key, text, title } (key)}
		<Table.Cell class="max-sm:hidden">
			<div class="max-w-48 truncate text-muted-foreground" {title}>{text}</div>
		</Table.Cell>
	{/each}
	<Table.Cell class="max-sm:hidden">
		{#if collection.private}
			<span class="text-muted-foreground tabular-nums">{created}</span>
		{:else}
			<StatusBadge status={item.status} />
		{/if}
	</Table.Cell>
	<Table.Cell>
		<!-- Private items that can't be changed have nothing in it. -->
		{#if canEdit || canDelete || !collection.private}
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button.Root
							{...props}
							variant="ghost"
							size="icon"
							aria-label={m.actions_for({ path: item.title })}
						>
							<EllipsisIcon />
						</Button.Root>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" class="w-48">
					{#if !collection.private}
						{#if canPublish && item.status !== 'published'}
							<DropdownMenu.Item onSelect={onpublish}>
								<GlobeIcon />
								{m.publish()}
							</DropdownMenu.Item>
						{/if}
						{#if canPublish && item.status !== 'draft'}
							<DropdownMenu.Item onSelect={onunpublish}>
								<GlobeOffIcon />
								{m.unpublish()}
							</DropdownMenu.Item>
						{/if}
						<PreviewItem draft={getItemDraft(item.id)} />
						{#if item.status !== 'draft' && item.path}<VisitItem path={item.path} />{/if}
					{/if}
					{#if canEdit}
						<DropdownMenu.Item onSelect={onduplicate}>
							<CopyIcon />
							{m.duplicate_label()}
						</DropdownMenu.Item>
					{/if}
					{#if canMove}
						<DropdownMenu.Item onSelect={onmove}>
							<LinkIcon />
							{getEditSlugLabel(collection)}
						</DropdownMenu.Item>
					{/if}
					{#if canDelete}
						{#if canEdit || !collection.private}<DropdownMenu.Separator />{/if}
						<DropdownMenu.Item variant="destructive" onSelect={ondelete}>
							<TrashIcon />
							{m.delete_()}
						</DropdownMenu.Item>
					{/if}
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		{/if}
	</Table.Cell>
</Table.Row>
