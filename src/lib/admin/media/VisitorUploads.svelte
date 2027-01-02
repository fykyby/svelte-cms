<script lang="ts">
	import { Badge, Button, EmptyState, Link, Table } from '@fykyby/svelte-ui';
	import FileUpIcon from '@lucide/svelte/icons/file-up';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { m } from '../../paraglide/messages.js';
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
		label: MEDIA_USAGES[value]()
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
		<FilterMenu label={m.usage()} value={query.usage} options={usages} onchange={filter} />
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
		<span class="text-muted-foreground">{m.not_used()}</span>
	{/if}
{/snippet}

{#if list.total || isNarrowed}
	<Toolbar {actions}>
		<ListSearch
			label={m.search_uploads()}
			write={(search: string) => writeUploadListQuery({ ...query, search, page: 1 })}
		/>
	</Toolbar>
{/if}

{#if list.total}
	<TablePanel>
		<Table.Header>
			<Table.Row>
				{#if canDelete}<SelectAll {selection} />{/if}
				<SortHead label={m.name()} column="name" {query} write={writeUploadListQuery} />
				<SortHead
					label={m.uploaded_by()}
					column="owner"
					{query}
					write={writeUploadListQuery}
					class="max-sm:hidden"
				/>
				<Table.Head class="max-sm:hidden">{m.used_in()}</Table.Head>
				<SortHead
					label={m.size()}
					column="size"
					{query}
					write={writeUploadListQuery}
					class="max-lg:hidden"
				/>
				<SortHead
					label={m.uploaded()}
					column="created"
					{query}
					write={writeUploadListQuery}
					class="max-lg:hidden"
				/>
				<Table.Head><span class="sr-only">{m.actions()}</span></Table.Head>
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
							{#if isPublic}<Badge.Root variant="secondary">{m.public_access()}</Badge.Root>{/if}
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
							<span class="text-muted-foreground">{m.unknown()}</span>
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
								aria-label={m.delete_named_label({ name })}
								title={m.delete_()}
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
	<p class="text-center text-subhead text-muted-foreground">{m.nothing_found()}</p>
{:else}
	<EmptyState.Root>
		<EmptyState.Icon><FileUpIcon /></EmptyState.Icon>
		<EmptyState.Header>
			<EmptyState.Title level={2}>{m.no_uploads_yet()}</EmptyState.Title>
			<EmptyState.Description>
				{m.files_that_visitors_send_with_a_form()}
			</EmptyState.Description>
		</EmptyState.Header>
	</EmptyState.Root>
{/if}

{#if deleted}
	<BulkDialog
		action="delete"
		rows={deleted}
		noun={{ one: m.noun_file(), many: m.noun_files() }}
		remote={deleteUploads}
		list={listUploads}
		{selection}
		onclose={() => (deleted = undefined)}
	>
		{m.only_files_that_nothing_uses_can_be()}
	</BulkDialog>
{/if}
