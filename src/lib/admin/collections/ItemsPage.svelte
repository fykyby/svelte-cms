<script lang="ts">
	import { Button, EmptyState, Table } from '@fykyby/svelte-ui';
	import DatabaseIcon from '@lucide/svelte/icons/database';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { ItemSummary } from '../../core/collections.js';
	import type { CmsConfig } from '../../core/config.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import {
		getColumnLabel,
		getDefaultColumns,
		readItemListQuery,
		writeItemListQuery,
		type ItemListQuery
	} from '../../core/item-lists.js';
	import { collectionPath, COLLECTIONS_PATH } from '../../core/paths.js';
	import { listItems } from '../../remote/admin-collections.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import type { BulkAction } from '../bulk/bulk-action.js';
	import BulkActions from '../bulk/BulkActions.svelte';
	import SelectAll from '../bulk/SelectAll.svelte';
	import { Selection } from '../bulk/selection.svelte.js';
	import ListPagination from '../ListPagination.svelte';
	import ListSearch from '../ListSearch.svelte';
	import Toolbar from '../Toolbar.svelte';
	import BulkItemsDialog from './BulkItemsDialog.svelte';
	import ColumnsMenu from './ColumnsMenu.svelte';
	import CreateItemDialog from './CreateItemDialog.svelte';
	import DeleteItemDialog from './DeleteItemDialog.svelte';
	import ItemFilters from './ItemFilters.svelte';
	import ItemRow from './ItemRow.svelte';
	import MoveItemDialog from './MoveItemDialog.svelte';
	import PublishItemDialog from './PublishItemDialog.svelte';
	import { loadColumns, saveColumns } from './stored-columns.js';
	import UnpublishItemDialog from './UnpublishItemDialog.svelte';

	let { config, collection }: { config: CmsConfig; collection: CollectionDefinition } = $props();

	/** The columns that someone chose in this browser. The server doesn't know them. */
	let ownColumns = $state.raw<string[]>();
	onMount(() => (ownColumns = loadColumns(collection)));
	const columns = $derived(ownColumns ?? getDefaultColumns(collection));

	const query = $derived(readItemListQuery(page.url));
	const list = $derived(await listItems({ collection: collection.name, ...query, columns }));
	const opened = $derived({ ...query, page: list.page });
	const isNarrowed = $derived(
		!!query.search || !!query.status || Object.keys(query.filters).length > 0
	);
	const noun = $derived(collection.itemLabel.toLowerCase());

	const selection = new Selection(
		() => list.items,
		() => query
	);

	let dialog = $state.raw<
		| { type: 'create' }
		| { type: 'bulk'; action: BulkAction; items: ItemSummary[] }
		| { type: 'move' | 'publish' | 'unpublish' | 'delete'; item: ItemSummary }
		| undefined
	>();
	const close = () => (dialog = undefined);

	function filter(changes: Partial<ItemListQuery>) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(collectionPath(collection.name, { ...query, page: 1, ...changes }), { reset: false });
	}
</script>

{#snippet actions()}
	{#if selection.rows.length}
		<BulkActions
			{selection}
			onpublish={(items: ItemSummary[]) => (dialog = { type: 'bulk', action: 'publish', items })}
			onunpublish={(items: ItemSummary[]) =>
				(dialog = { type: 'bulk', action: 'unpublish', items })}
			ondelete={(items: ItemSummary[]) => (dialog = { type: 'bulk', action: 'delete', items })}
		/>
	{:else}
		<Button.Root onclick={() => (dialog = { type: 'create' })}>
			<PlusIcon data-icon="inline-start" /> New {noun}
		</Button.Root>
	{/if}
{/snippet}

{#snippet filters()}
	<ItemFilters {collection} {query} onchange={filter} />
{/snippet}

<AdminPage title={collection.label} back={{ href: COLLECTIONS_PATH, label: 'Back to collections' }}>
	<Toolbar {actions}>
		{#if list.total || isNarrowed}
			<ListSearch
				label="Search {collection.label}"
				write={(search: string) => writeItemListQuery({ ...query, search, page: 1 })}
			/>
		{/if}
	</Toolbar>
	{#if list.total || isNarrowed}
		<Toolbar actions={filters}>
			<ColumnsMenu
				{collection}
				{columns}
				onchange={(next: string[]) => {
					ownColumns = next;
					saveColumns(collection, next);
				}}
			/>
		</Toolbar>
	{/if}

	{#if list.total}
		<div class="overflow-hidden rounded-card glass">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<SelectAll {selection} />
						<Table.Head>Title</Table.Head>
						{#each columns as key (key)}
							<Table.Head class="max-sm:hidden">{getColumnLabel(collection, key)}</Table.Head>
						{/each}
						<Table.Head class="max-sm:hidden">Status</Table.Head>
						<Table.Head><span class="sr-only">Actions</span></Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each list.items as item (item.id)}
						<ItemRow
							{config}
							{collection}
							{item}
							{columns}
							list={opened}
							selected={selection.has(item)}
							onselect={(selected: boolean) => selection.set(item, selected)}
							onmove={() => (dialog = { type: 'move', item })}
							onpublish={() => (dialog = { type: 'publish', item })}
							onunpublish={() => (dialog = { type: 'unpublish', item })}
							ondelete={() => (dialog = { type: 'delete', item })}
						/>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
		<ListPagination
			{list}
			write={(number: number) => writeItemListQuery({ ...query, page: number })}
		/>
	{:else if isNarrowed}
		<p class="text-center text-subhead text-muted-foreground">Nothing found.</p>
	{:else}
		<EmptyState.Root>
			<EmptyState.Icon><DatabaseIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={2}>Nothing here yet</EmptyState.Title>
				<EmptyState.Description>Create the first {noun}.</EmptyState.Description>
			</EmptyState.Header>
		</EmptyState.Root>
	{/if}
</AdminPage>

{#if dialog?.type === 'create'}
	<CreateItemDialog {collection} list={opened} onclose={close} />
{:else if dialog?.type === 'move'}
	<MoveItemDialog {collection} item={dialog.item} onclose={close} />
{:else if dialog?.type === 'publish'}
	<PublishItemDialog item={dialog.item} onclose={close} />
{:else if dialog?.type === 'unpublish'}
	<UnpublishItemDialog item={dialog.item} onclose={close} />
{:else if dialog?.type === 'delete'}
	<DeleteItemDialog item={dialog.item} onclose={close} />
{:else if dialog?.type === 'bulk'}
	<BulkItemsDialog
		action={dialog.action}
		{collection}
		items={dialog.items}
		{selection}
		onclose={close}
	/>
{/if}
