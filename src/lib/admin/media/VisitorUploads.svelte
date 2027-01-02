<script lang="ts">
	import { Badge, Button, EmptyState, Link, Table } from '@fykyby/svelte-ui';
	import FileUpIcon from '@lucide/svelte/icons/file-up';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { showMoment } from '../../core/admin-dates.js';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { formatBytes, MEDIA_USAGES } from '../../core/media.js';
	import { itemEditorPath, UPLOADS_PATH } from '../../core/paths.js';
	import {
		readUploadListQuery,
		writeUploadListQuery,
		type UploadListQuery,
		type UploadSummary
	} from '../../core/uploads.js';
	import { deleteUploads, listUploads } from '../../remote/admin-uploads.remote.js';
	import { getAccess } from '../access.js';
	import BulkActions from '../bulk/BulkActions.svelte';
	import BulkDialog from '../bulk/BulkDialog.svelte';
	import SelectAll from '../bulk/SelectAll.svelte';
	import { Selection } from '../bulk/selection.svelte.js';
	import SelectRow from '../bulk/SelectRow.svelte';
	import FilterMenu from '../FilterMenu.svelte';
	import ListPagination from '../ListPagination.svelte';
	import ListSearch from '../ListSearch.svelte';
	import SortHead from '../table/SortHead.svelte';
	import TablePanel from '../table/TablePanel.svelte';
	import Toolbar from '../Toolbar.svelte';

	/** The section of the Media page for what visitors sent with the forms of the site. */
	const query = $derived(readUploadListQuery(page.url));
	/** For links, which must not lead to the last search while the results of the next one load. */
	const latest = $derived(readUploadListQuery($state.eager(page.url)));
	const list = $derived(await listUploads(query));
	const isNarrowed = $derived(!!query.search || !!query.usage);

	const usages = (Object.keys(MEDIA_USAGES) as (keyof typeof MEDIA_USAGES)[]).map((value) => ({
		value,
		label: MEDIA_USAGES[value]
	}));

	const canDelete = getAccess().can('uploads.delete');

	const selection = new Selection(
		() => list.items,
		() => query
	);
	let deleted = $state.raw<UploadSummary[]>();

	function filter(usage: UploadListQuery['usage']) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(UPLOADS_PATH + writeUploadListQuery({ ...query, usage, page: 1 }), { reset: false });
	}
</script>

{#snippet actions()}
	{#if selection.rows.length}
		<BulkActions {selection} ondelete={(files: UploadSummary[]) => (deleted = files)} />
	{:else}
		<FilterMenu label="Usage" value={query.usage} options={usages} onchange={filter} />
	{/if}
{/snippet}

{#snippet holders({ items }: UploadSummary)}
	{const first = $derived(items[0])}
	{#if first}
		<div class="flex items-baseline gap-1">
			<Link.Root
				href={itemEditorPath(first.collection, first.id)}
				variant="subtle"
				class="min-w-0 truncate"
			>
				{first.title}
			</Link.Root>
			{#if items.length > 1}
				<span class="shrink-0 text-muted-foreground">+{items.length - 1}</span>
			{/if}
		</div>
	{:else}
		<span class="text-muted-foreground">Not used</span>
	{/if}
{/snippet}

{#if list.total || isNarrowed}
	<Toolbar {actions}>
		<ListSearch
			label="Search uploads"
			write={(search: string) => writeUploadListQuery({ ...query, search, page: 1 })}
		/>
	</Toolbar>
{/if}

{#if list.total}
	<TablePanel>
		<Table.Header>
			<Table.Row>
				{#if canDelete}<SelectAll {selection} />{/if}
				<SortHead label="Name" column="name" {query} write={writeUploadListQuery} />
				<SortHead
					label="Uploaded by"
					column="owner"
					{query}
					write={writeUploadListQuery}
					class="max-sm:hidden"
				/>
				<Table.Head class="max-sm:hidden">Used in</Table.Head>
				<SortHead
					label="Size"
					column="size"
					{query}
					write={writeUploadListQuery}
					class="max-lg:hidden"
				/>
				<SortHead
					label="Uploaded"
					column="created"
					{query}
					write={writeUploadListQuery}
					class="max-lg:hidden"
				/>
				<Table.Head><span class="sr-only">Actions</span></Table.Head>
			</Table.Row>
		</Table.Header>
		<Table.Body>
			{#each list.items as file (file.id)}
				{const { name, url, size, isPublic, createdAt, owner } = $derived(file)}
				<Table.Row data-state={selection.has(file) && 'selected'}>
					<SelectRow
						{name}
						selected={selection.has(file)}
						onselect={canDelete ? (selected: boolean) => selection.set(file, selected) : undefined}
					/>
					<!-- `max-w-0` lets long text be cut off instead of widening the table. -->
					<Table.Cell class="w-full max-w-0 sm:w-1/2">
						<div class="flex items-center gap-2">
							<Link.Root
								href={url}
								download=""
								variant="subtle"
								class="min-w-0 truncate font-medium"
							>
								{name}
							</Link.Root>
							{#if isPublic}<Badge.Root variant="secondary">Public</Badge.Root>{/if}
						</div>
						<!-- Small screens have no room for the other columns. -->
						<div class="truncate text-footnote text-muted-foreground sm:hidden">
							{[owner?.name, formatBytes(size)].filter(Boolean).join(' · ')}
						</div>
					</Table.Cell>
					<Table.Cell class="w-1/4 max-w-0 max-sm:hidden">
						{#if owner}
							<div class="truncate" title={owner.email}>{owner.name}</div>
						{:else}
							<span class="text-muted-foreground">Unknown</span>
						{/if}
					</Table.Cell>
					<Table.Cell class="w-1/4 max-w-0 max-sm:hidden">{@render holders(file)}</Table.Cell>
					<Table.Cell class="tabular-nums max-lg:hidden">{formatBytes(size)}</Table.Cell>
					<Table.Cell class="tabular-nums max-lg:hidden">
						{showMoment(createdAt)}
					</Table.Cell>
					<Table.Cell>
						{#if canDelete}
							<Button.Root
								variant="ghost"
								size="icon"
								aria-label="Delete {name}"
								title="Delete"
								onclick={() => (deleted = [file])}
							>
								<TrashIcon />
							</Button.Root>
						{/if}
					</Table.Cell>
				</Table.Row>
			{/each}
		</Table.Body>
	</TablePanel>
	<ListPagination
		{list}
		write={(number: number) => writeUploadListQuery({ ...latest, page: number })}
	/>
{:else if isNarrowed}
	<p class="text-center text-subhead text-muted-foreground">Nothing found.</p>
{:else}
	<EmptyState.Root>
		<EmptyState.Icon><FileUpIcon /></EmptyState.Icon>
		<EmptyState.Header>
			<EmptyState.Title level={2}>No uploads yet</EmptyState.Title>
			<EmptyState.Description>
				Files that visitors send with a form on the site are listed here.
			</EmptyState.Description>
		</EmptyState.Header>
	</EmptyState.Root>
{/if}

{#if deleted}
	<BulkDialog
		action="delete"
		rows={deleted}
		noun={{ one: 'file', many: 'files' }}
		remote={deleteUploads}
		list={listUploads}
		{selection}
		onclose={() => (deleted = undefined)}
	>
		Only files that nothing uses can be deleted. Others go together with the item that has them. You
		can't undo this.
	</BulkDialog>
{/if}
