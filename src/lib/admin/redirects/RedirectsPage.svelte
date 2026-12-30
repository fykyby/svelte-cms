<script lang="ts">
	import { Button, EmptyState, Table } from '@fykyby/svelte-ui';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import SignpostIcon from '@lucide/svelte/icons/signpost';
	import { page } from '$app/state';
	import { readListQuery } from '../../core/pagination.js';
	import type { RedirectSummary } from '../../core/redirects.js';
	import { listRedirects } from '../../remote/admin-redirects.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import BulkActions from '../bulk/BulkActions.svelte';
	import SelectAll from '../bulk/SelectAll.svelte';
	import { Selection } from '../bulk/selection.svelte.js';
	import ListPagination from '../ListPagination.svelte';
	import ListSearch from '../ListSearch.svelte';
	import SortHead from '../table/SortHead.svelte';
	import TablePanel from '../table/TablePanel.svelte';
	import Toolbar from '../Toolbar.svelte';
	import BulkRedirectsDialog from './BulkRedirectsDialog.svelte';
	import DeleteRedirectDialog from './DeleteRedirectDialog.svelte';
	import RedirectDialog from './RedirectDialog.svelte';
	import RedirectRow from './RedirectRow.svelte';

	const query = $derived(readListQuery(page.url));
	/** For links, which must not lead to the last search while the results of the next one load. */
	const latest = $derived(readListQuery($state.eager(page.url)));
	const list = $derived(await listRedirects(query));

	const selection = new Selection(
		() => list.items,
		() => query
	);

	let dialog = $state.raw<
		| { type: 'create' }
		| { type: 'bulk'; redirects: RedirectSummary[] }
		| { type: 'edit' | 'delete'; redirect: RedirectSummary }
		| undefined
	>();
	const close = () => (dialog = undefined);
</script>

{#snippet actions()}
	{#if selection.rows.length}
		<BulkActions
			{selection}
			ondelete={(redirects: RedirectSummary[]) => (dialog = { type: 'bulk', redirects })}
		/>
	{:else}
		<Button.Root onclick={() => (dialog = { type: 'create' })}>
			<PlusIcon data-icon="inline-start" /> New redirect
		</Button.Root>
	{/if}
{/snippet}

<AdminPage title="Redirects" fill>
	<Toolbar {actions}>
		{#if list.total || query.search}<ListSearch label="Search redirects" />{/if}
	</Toolbar>

	{#if list.total}
		<TablePanel>
			<Table.Header>
				<Table.Row>
					<SelectAll {selection} />
					<SortHead label="From" column="from" {query} start="from" />
					<SortHead label="To" column="to" {query} start="from" class="max-sm:hidden" />
					<SortHead label="Type" column="type" {query} start="from" class="max-sm:hidden" />
					<Table.Head><span class="sr-only">Actions</span></Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each list.items as redirect (redirect.id)}
					<RedirectRow
						{redirect}
						selected={selection.has(redirect)}
						onselect={(selected: boolean) => selection.set(redirect, selected)}
						onedit={() => (dialog = { type: 'edit', redirect })}
						ondelete={() => (dialog = { type: 'delete', redirect })}
					/>
				{/each}
			</Table.Body>
		</TablePanel>
		<ListPagination {list} query={latest} />
	{:else if query.search}
		<p class="text-center text-subhead text-muted-foreground">No redirects found.</p>
	{:else}
		<EmptyState.Root>
			<EmptyState.Icon><SignpostIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={2}>No redirects yet</EmptyState.Title>
				<EmptyState.Description>
					Send visitors from an old path to a page that exists.
				</EmptyState.Description>
			</EmptyState.Header>
		</EmptyState.Root>
	{/if}
</AdminPage>

{#if dialog?.type === 'create'}
	<RedirectDialog onclose={close} />
{:else if dialog?.type === 'edit'}
	<RedirectDialog redirect={dialog.redirect} onclose={close} />
{:else if dialog?.type === 'delete'}
	<DeleteRedirectDialog redirect={dialog.redirect} onclose={close} />
{:else if dialog?.type === 'bulk'}
	<BulkRedirectsDialog redirects={dialog.redirects} {selection} onclose={close} />
{/if}
