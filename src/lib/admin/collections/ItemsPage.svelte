<script lang="ts">
	import { Button, EmptyState, Table } from '@fykyby/svelte-ui';
	import DatabaseIcon from '@lucide/svelte/icons/database';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
	import { getItemNoun, getLabel } from '../../core/labels.js';
	import type { ItemSummary } from '../../core/collections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import {
		getColumnLabel,
		getColumnSort,
		getDefaultColumns,
		readItemListQuery,
		writeItemListQuery,
		type ItemListQuery
	} from '../../core/item-lists.js';
	import { parseSort } from '../../core/sorting.js';
	import { collectionPath, COLLECTIONS_PATH } from '../../core/paths.js';
	import { listItems } from '../../remote/admin-collections.remote.js';
	import { getAccess } from '../access.js';
	import AdminPage from '../AdminPage.svelte';
	import type { BulkAction } from '../bulk/bulk-action.js';
	import BulkActions from '../bulk/BulkActions.svelte';
	import SelectAll from '../bulk/SelectAll.svelte';
	import { Selection } from '../bulk/selection.svelte.js';
	import ListPagination from '../ListPagination.svelte';
	import ListSearch from '../ListSearch.svelte';
	import SortHead from '../table/SortHead.svelte';
	import TablePanel from '../table/TablePanel.svelte';
	import Toolbar from '../Toolbar.svelte';
	import BulkItemsDialog from './BulkItemsDialog.svelte';
	import ColumnsMenu from './ColumnsMenu.svelte';
	import CreateItemDialog from './CreateItemDialog.svelte';
	import DeleteItemDialog from './DeleteItemDialog.svelte';
	import DuplicateItemDialog from './DuplicateItemDialog.svelte';
	import ItemFilters from './ItemFilters.svelte';
	import ItemRow from './ItemRow.svelte';
	import MoveItemDialog from './MoveItemDialog.svelte';
	import PublishItemDialog from './PublishItemDialog.svelte';
	import { loadColumns, saveColumns } from './stored-columns.js';
	import UnpublishItemDialog from './UnpublishItemDialog.svelte';

	let { collection }: { collection: CollectionDefinition } = $props();

	const access = getAccess();
	const canCreate = $derived(!collection.readOnly && access.canUseItems(collection, 'edit'));
	const canPublish = $derived(!collection.private && access.canUseItems(collection, 'publish'));
	const canDelete = $derived(access.canUseItems(collection, 'delete'));
	const canSelect = $derived(canPublish || canDelete);

	/** The columns that someone chose in this browser. The server doesn't know them. */
	let ownColumns = $state.raw<string[]>();
	onMount(() => (ownColumns = loadColumns(collection)));
	const columns = $derived(ownColumns ?? getDefaultColumns(collection));

	const query = $derived(readItemListQuery(page.url));
	/** For links, which must not lead to the last search while the results of the next one load. */
	const latest = $derived(readItemListQuery($state.eager(page.url)));
	const list = $derived(await listItems({ collection: collection.name, ...query, columns }));
	const isNarrowed = $derived(
		!!query.search || !!query.status || Object.keys(query.filters).length > 0
	);
	/** Whether there is anything to search, filter or show in columns. */
	const isListed = $derived(list.total > 0 || isNarrowed);
	const noun = $derived(getItemNoun(collection));

	const selection = new Selection(
		() => list.items,
		() => query
	);

	let dialog = $state.raw<
		| { type: 'create' }
		| { type: 'bulk'; action: BulkAction; items: ItemSummary[] }
		| { type: 'duplicate' | 'move' | 'publish' | 'unpublish' | 'delete'; item: ItemSummary }
		| undefined
	>();
	const close = () => (dialog = undefined);

	function showColumns(next: string[]) {
		const sorted = query.sort && parseSort(query.sort).key;
		const hidden = columns.filter((key) => !next.includes(key));
		ownColumns = next;
		saveColumns(collection, next);
		// Nothing would say what the list is sorted by, or let anyone change it.
		if (sorted && hidden.some((key) => getColumnSort(collection, key) === sorted)) {
			filter({ sort: undefined });
		}
	}

	function filter(changes: Partial<ItemListQuery>) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(collectionPath(collection.name, { ...query, page: 1, ...changes }), { reset: false });
	}
</script>

{#snippet actions()}
	{#if selection.rows.length}
		<BulkActions
			{selection}
			onpublish={canPublish
				? (items: ItemSummary[]) => (dialog = { type: 'bulk', action: 'publish', items })
				: undefined}
			onunpublish={canPublish
				? (items: ItemSummary[]) => (dialog = { type: 'bulk', action: 'unpublish', items })
				: undefined}
			ondelete={canDelete
				? (items: ItemSummary[]) => (dialog = { type: 'bulk', action: 'delete', items })
				: undefined}
		/>
	{:else if canCreate}
		<Button.Root onclick={() => (dialog = { type: 'create' })}>
			<PlusIcon data-icon="inline-start" />
			{m.new_item_noun({ noun })}
		</Button.Root>
	{:else if isListed}
		<!-- With nothing else to do here, these don't need a row of their own. -->
		{@render filters()}
		{@render columnsMenu()}
	{/if}
{/snippet}

{#snippet columnsMenu()}
	<ColumnsMenu {collection} {columns} onchange={showColumns} />
{/snippet}

{#snippet filters()}
	<ItemFilters {collection} {query} onchange={filter} />
{/snippet}

<AdminPage
	title={getLabel(collection)}
	back={{ href: COLLECTIONS_PATH, label: m.back_to_collections() }}
	fill
>
	<Toolbar {actions}>
		{#if isListed}
			<ListSearch
				label={m.search({ label: getLabel(collection) })}
				write={(search: string) => writeItemListQuery({ ...query, search, page: 1 })}
			/>
		{/if}
	</Toolbar>
	{#if isListed && canCreate}
		<Toolbar actions={filters}>
			{@render columnsMenu()}
		</Toolbar>
	{/if}

	{#if list.total}
		<TablePanel>
			<Table.Header>
				<Table.Row>
					{#if canSelect}<SelectAll {selection} />{/if}
					<SortHead label={m.title()} column="title" {query} write={writeItemListQuery} />
					{#each columns as key (key)}
						{const label = $derived(getColumnLabel(collection, key))}
						{const sort = $derived(getColumnSort(collection, key))}
						{#if sort}<SortHead
								{label}
								column={sort}
								{query}
								write={writeItemListQuery}
								class="max-sm:hidden"
							/>{:else}<Table.Head class="max-sm:hidden">{label}</Table.Head>{/if}
					{/each}
					<SortHead
						label={collection.private ? m.created() : m.status()}
						column={collection.private ? 'created' : 'status'}
						{query}
						write={writeItemListQuery}
						class="max-sm:hidden"
					/>
					<Table.Head><span class="sr-only">{m.actions()}</span></Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each list.items as item (item.id)}
					<ItemRow
						{collection}
						{item}
						{columns}
						list={latest}
						selected={selection.has(item)}
						onselect={canSelect ? (selected: boolean) => selection.set(item, selected) : undefined}
						onduplicate={() => (dialog = { type: 'duplicate', item })}
						onmove={() => (dialog = { type: 'move', item })}
						onpublish={() => (dialog = { type: 'publish', item })}
						onunpublish={() => (dialog = { type: 'unpublish', item })}
						ondelete={() => (dialog = { type: 'delete', item })}
					/>
				{/each}
			</Table.Body>
		</TablePanel>
		<ListPagination
			{list}
			write={(number: number) => writeItemListQuery({ ...latest, page: number })}
		/>
	{:else if isNarrowed}
		<p class="text-center text-subhead text-muted-foreground">{m.nothing_found()}</p>
	{:else}
		<EmptyState.Root>
			<EmptyState.Icon><DatabaseIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={2}>{m.nothing_here_yet_title()}</EmptyState.Title>
				<EmptyState.Description>
					{collection.readOnly
						? m.each_that_the_site_saves_is_listed({ noun })
						: canCreate
							? m.create_the_first({ noun })
							: m.nobody_has_created_a_yet({ noun })}
				</EmptyState.Description>
			</EmptyState.Header>
		</EmptyState.Root>
	{/if}
</AdminPage>

{#if dialog?.type === 'create'}
	<CreateItemDialog {collection} list={latest} onclose={close} />
{:else if dialog?.type === 'duplicate'}
	<DuplicateItemDialog {collection} item={dialog.item} list={latest} onclose={close} />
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
