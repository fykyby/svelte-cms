<script lang="ts">
	import { Button, EmptyState, Table } from '@fykyby/svelte-ui';
	import BlocksIcon from '@lucide/svelte/icons/blocks';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { page } from '$app/state';
	import { findBlock, type CmsConfig } from '../../core/config.js';
	import { readListQuery } from '../../core/pagination.js';
	import type { SharedBlockSummary } from '../../core/shared-blocks.js';
	import { listSharedBlocks } from '../../remote/admin-shared-blocks.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import BulkActions from '../bulk/BulkActions.svelte';
	import SelectAll from '../bulk/SelectAll.svelte';
	import { Selection } from '../bulk/selection.svelte.js';
	import ListPagination from '../ListPagination.svelte';
	import ListSearch from '../ListSearch.svelte';
	import SortHead from '../table/SortHead.svelte';
	import TablePanel from '../table/TablePanel.svelte';
	import Toolbar from '../Toolbar.svelte';
	import BulkSharedBlocksDialog from './BulkSharedBlocksDialog.svelte';
	import CreateSharedBlockDialog from './CreateSharedBlockDialog.svelte';
	import DeleteSharedBlockDialog from './DeleteSharedBlockDialog.svelte';
	import DuplicateSharedBlockDialog from './DuplicateSharedBlockDialog.svelte';
	import RenameSharedBlockDialog from './RenameSharedBlockDialog.svelte';
	import SharedBlockRow from './SharedBlockRow.svelte';

	let { config }: { config: CmsConfig } = $props();

	const query = $derived(readListQuery(page.url));
	/** For links, which must not lead to the last search while the results of the next one load. */
	const latest = $derived(readListQuery($state.eager(page.url)));
	const list = $derived(await listSharedBlocks(query));

	const selection = new Selection(
		() => list.items,
		() => query
	);

	let dialog = $state.raw<
		| { type: 'create' }
		| { type: 'bulk'; action: 'publish' | 'delete'; blocks: SharedBlockSummary[] }
		| { type: 'duplicate' | 'rename' | 'delete'; block: SharedBlockSummary }
		| undefined
	>();
	const close = () => (dialog = undefined);
</script>

{#snippet actions()}
	{#if selection.rows.length}
		<BulkActions
			{selection}
			onpublish={(blocks: SharedBlockSummary[]) =>
				(dialog = { type: 'bulk', action: 'publish', blocks })}
			ondelete={(blocks: SharedBlockSummary[]) =>
				(dialog = { type: 'bulk', action: 'delete', blocks })}
		/>
	{:else}
		<Button.Root onclick={() => (dialog = { type: 'create' })}>
			<PlusIcon data-icon="inline-start" /> New shared block
		</Button.Root>
	{/if}
{/snippet}

<AdminPage title="Shared blocks" fill>
	<Toolbar {actions}>
		{#if list.total || query.search}<ListSearch label="Search shared blocks" />{/if}
	</Toolbar>

	{#if list.total}
		<TablePanel>
			<Table.Header>
				<Table.Row>
					<SelectAll {selection} />
					<SortHead label="Name" column="name" {query} start="name" />
					<SortHead label="Block" column="type" {query} start="name" class="max-sm:hidden" />
					<SortHead
						label="Pages"
						column="pages"
						{query}
						start="name"
						class="text-right max-sm:hidden"
					/>
					<SortHead label="Status" column="status" {query} start="name" class="max-sm:hidden" />
					<Table.Head><span class="sr-only">Actions</span></Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each list.items as block (block.id)}
					<SharedBlockRow
						{block}
						type={findBlock(config, block.type)?.definition.label ?? block.type}
						selected={selection.has(block)}
						onselect={(selected: boolean) => selection.set(block, selected)}
						onduplicate={() => (dialog = { type: 'duplicate', block })}
						onrename={() => (dialog = { type: 'rename', block })}
						ondelete={() => (dialog = { type: 'delete', block })}
					/>
				{/each}
			</Table.Body>
		</TablePanel>
		<ListPagination {list} query={latest} />
	{:else if query.search}
		<p class="text-center text-subhead text-muted-foreground">No shared blocks found.</p>
	{:else}
		<EmptyState.Root>
			<EmptyState.Icon><BlocksIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={2}>No shared blocks yet</EmptyState.Title>
				<EmptyState.Description>
					Write a block once, and show it on as many pages as you like.
				</EmptyState.Description>
			</EmptyState.Header>
		</EmptyState.Root>
	{/if}
</AdminPage>

{#if dialog?.type === 'create'}
	<CreateSharedBlockDialog {config} onclose={close} />
{:else if dialog?.type === 'duplicate'}
	<DuplicateSharedBlockDialog block={dialog.block} onclose={close} />
{:else if dialog?.type === 'rename'}
	<RenameSharedBlockDialog block={dialog.block} onclose={close} />
{:else if dialog?.type === 'delete'}
	<DeleteSharedBlockDialog block={dialog.block} onclose={close} />
{:else if dialog?.type === 'bulk'}
	<BulkSharedBlocksDialog
		action={dialog.action}
		blocks={dialog.blocks}
		{selection}
		onclose={close}
	/>
{/if}
