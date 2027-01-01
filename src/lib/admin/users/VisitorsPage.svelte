<script lang="ts">
	import { Button, EmptyState, Link, Table } from '@fykyby/svelte-ui';
	import ContactIcon from '@lucide/svelte/icons/contact';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { showDate } from '../../core/admin-dates.js';
	import { page } from '$app/state';
	import { readListQuery } from '../../core/pagination.js';
	import { uploadListPath } from '../../core/uploads.js';
	import type { VisitorSummary } from '../../core/users.js';
	import { listVisitors } from '../../remote/admin-users.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import ListPagination from '../ListPagination.svelte';
	import ListSearch from '../ListSearch.svelte';
	import SortHead from '../table/SortHead.svelte';
	import TablePanel from '../table/TablePanel.svelte';
	import Toolbar from '../Toolbar.svelte';
	import RemoveVisitorDialog from './RemoveVisitorDialog.svelte';

	const query = $derived(readListQuery(page.url));
	/** For links, which must not lead to the last search while the results of the next one load. */
	const latest = $derived(readListQuery($state.eager(page.url)));
	const list = $derived(await listVisitors(query));

	let removed = $state.raw<VisitorSummary>();
</script>

<AdminPage title="Visitors" fill>
	{#if list.total || query.search}
		<Toolbar><ListSearch label="Search visitors" /></Toolbar>
	{/if}

	{#if list.total}
		<TablePanel>
			<Table.Header>
				<Table.Row>
					<SortHead label="Name" column="name" {query} />
					<SortHead label="Email" column="email" {query} class="max-sm:hidden" />
					<SortHead label="Uploads" column="uploads" {query} class="max-sm:hidden" />
					<SortHead label="Joined" column="created" {query} class="max-sm:hidden" />
					<Table.Head><span class="sr-only">Actions</span></Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each list.items as visitor (visitor.id)}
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
						<Table.Cell class="tabular-nums max-sm:hidden">
							{showDate(visitor.createdAt)}
						</Table.Cell>
						<Table.Cell>
							<Button.Root
								variant="ghost"
								size="icon"
								aria-label="Delete {visitor.email}"
								title="Delete"
								onclick={() => (removed = visitor)}
							>
								<TrashIcon />
							</Button.Root>
						</Table.Cell>
					</Table.Row>
				{/each}
			</Table.Body>
		</TablePanel>
		<ListPagination {list} query={latest} />
	{:else if query.search}
		<p class="text-center text-subhead text-muted-foreground">Nothing found.</p>
	{:else}
		<EmptyState.Root>
			<EmptyState.Icon><ContactIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={2}>No visitors yet</EmptyState.Title>
				<EmptyState.Description>
					Those who create an account on the site are listed here.
				</EmptyState.Description>
			</EmptyState.Header>
		</EmptyState.Root>
	{/if}
</AdminPage>

{#if removed}
	<RemoveVisitorDialog visitor={removed} onclose={() => (removed = undefined)} />
{/if}
