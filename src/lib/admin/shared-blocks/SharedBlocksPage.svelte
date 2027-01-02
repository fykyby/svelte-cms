<script lang="ts">
	import { Button, EmptyState, Table } from '@fykyby/svelte-ui';
	import BlocksIcon from '@lucide/svelte/icons/blocks';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
	import { getBlockLabel, type CmsConfig } from '../../core/config.js';
	import type { BlockDefinition } from '../../core/definitions.js';
	import { readListQuery } from '../../core/pagination.js';
	import type { SharedBlockSummary } from '../../core/shared-blocks.js';
	import { listSharedBlocks } from '../../remote/admin-shared-blocks.remote.js';
	import { getAccess } from '../access.js';
	import AdminPage from '../AdminPage.svelte';
	import BulkActions from '../bulk/BulkActions.svelte';
	import SelectAll from '../bulk/SelectAll.svelte';
	import { Selection } from '../bulk/selection.svelte.js';
	import BlockDialog from '../editor/BlockDialog.svelte';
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

	const access = getAccess();
	const canPublish = $derived(access.can('shared-blocks.publish'));
	const canDelete = $derived(access.can('shared-blocks.delete'));
	const canSelect = $derived(canPublish || canDelete);

	const query = $derived(readListQuery(page.url));
	/** For links, which must not lead to the last search while the results of the next one load. */
	const latest = $derived(readListQuery($state.eager(page.url)));
	const list = $derived(await listSharedBlocks(query));

	const selection = new Selection(
		() => list.items,
		() => query
	);

	let dialog = $state.raw<
		| { type: 'create'; block: BlockDefinition }
		| { type: 'bulk'; action: 'publish' | 'delete'; blocks: SharedBlockSummary[] }
		| { type: 'duplicate' | 'rename' | 'delete'; block: SharedBlockSummary }
		| undefined
	>();
	const close = () => (dialog = undefined);

	let choosing = $state(false);
	/** Those for the page of a collection show its item, so they can't be shared. */
	const blocks = $derived(
		config.blocks.map(({ definition }) => definition).filter(({ item }) => !item)
	);
</script>

{#snippet actions()}
	{#if selection.rows.length}
		<BulkActions
			{selection}
			onpublish={canPublish
				? (blocks: SharedBlockSummary[]) => (dialog = { type: 'bulk', action: 'publish', blocks })
				: undefined}
			ondelete={canDelete
				? (blocks: SharedBlockSummary[]) => (dialog = { type: 'bulk', action: 'delete', blocks })
				: undefined}
		/>
	{:else if access.can('shared-blocks.edit')}
		<Button.Root onclick={() => (choosing = true)}>
			<PlusIcon data-icon="inline-start" />
			{m.new_shared_block()}
		</Button.Root>
	{/if}
{/snippet}

<AdminPage title={m.shared_blocks()} fill>
	<Toolbar {actions}>
		{#if list.total || query.search}<ListSearch label={m.search_shared_blocks()} />{/if}
	</Toolbar>

	{#if list.total}
		<TablePanel>
			<Table.Header>
				<Table.Row>
					{#if canSelect}<SelectAll {selection} />{/if}
					<SortHead label={m.name()} column="name" {query} start="name" />
					<SortHead label={m.block()} column="type" {query} start="name" class="max-sm:hidden" />
					<SortHead
						label={m.pages()}
						column="pages"
						{query}
						start="name"
						class="text-right max-sm:hidden"
					/>
					<SortHead label={m.status()} column="status" {query} start="name" class="max-sm:hidden" />
					<Table.Head><span class="sr-only">{m.actions()}</span></Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each list.items as block (block.id)}
					<SharedBlockRow
						{block}
						type={getBlockLabel(config, block.type)}
						selected={selection.has(block)}
						onselect={canSelect ? (selected: boolean) => selection.set(block, selected) : undefined}
						onduplicate={() => (dialog = { type: 'duplicate', block })}
						onrename={() => (dialog = { type: 'rename', block })}
						ondelete={() => (dialog = { type: 'delete', block })}
					/>
				{/each}
			</Table.Body>
		</TablePanel>
		<ListPagination {list} query={latest} />
	{:else if query.search}
		<p class="text-center text-subhead text-muted-foreground">{m.no_shared_blocks_found()}</p>
	{:else}
		<EmptyState.Root>
			<EmptyState.Icon><BlocksIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={2}>{m.no_shared_blocks_yet()}</EmptyState.Title>
				<EmptyState.Description>
					{m.write_a_block_once_and_show_it()}
				</EmptyState.Description>
			</EmptyState.Header>
		</EmptyState.Root>
	{/if}
</AdminPage>

<BlockDialog
	bind:open={choosing}
	label={m.new_shared_block()}
	{blocks}
	onselect={(block: BlockDefinition) => (dialog = { type: 'create', block })}
/>

{#if dialog?.type === 'create'}
	<CreateSharedBlockDialog block={dialog.block} onclose={close} />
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
