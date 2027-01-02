<script lang="ts">
	import { Button, EmptyState, Table } from '@fykyby/svelte-ui';
	import FileTextIcon from '@lucide/svelte/icons/file-text';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import PencilLineIcon from '@lucide/svelte/icons/pencil-line';
	import SearchCheckIcon from '@lucide/svelte/icons/search-check';
	import SearchXIcon from '@lucide/svelte/icons/search-x';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
	import type { CmsConfig } from '../../core/config.js';
	import {
		readPageListQuery,
		writePageListQuery,
		type PageFilters as Filters
	} from '../../core/page-lists.js';
	import type { PageSummary } from '../../core/page-settings.js';
	import { pageListPath } from '../../core/paths.js';
	import { listPages } from '../../remote/admin-pages.remote.js';
	import { getAccess } from '../access.js';
	import AdminPage from '../AdminPage.svelte';
	import type { BulkAction, SearchAction } from '../bulk/bulk-action.js';
	import BulkActions from '../bulk/BulkActions.svelte';
	import SelectAll from '../bulk/SelectAll.svelte';
	import { Selection } from '../bulk/selection.svelte.js';
	import ListPagination from '../ListPagination.svelte';
	import ListSearch from '../ListSearch.svelte';
	import SortHead from '../table/SortHead.svelte';
	import TablePanel from '../table/TablePanel.svelte';
	import Toolbar from '../Toolbar.svelte';
	import ToolbarButton from '../ToolbarButton.svelte';
	import BulkPagesDialog from './BulkPagesDialog.svelte';
	import CreatePageDialog from './CreatePageDialog.svelte';
	import DeletePageDialog from './DeletePageDialog.svelte';
	import DuplicatePageDialog from './DuplicatePageDialog.svelte';
	import EditPageDialog from './EditPageDialog.svelte';
	import HeadsDialog from './HeadsDialog.svelte';
	import PageFilters from './PageFilters.svelte';
	import PageRow from './PageRow.svelte';
	import PublishDialog from './PublishDialog.svelte';
	import UnpublishDialog from './UnpublishDialog.svelte';

	let { config }: { config: CmsConfig } = $props();

	const access = getAccess();
	const canEdit = $derived(access.can('pages.edit'));
	const canPublish = $derived(access.can('pages.publish'));
	const canDelete = $derived(access.can('pages.delete'));
	const canSelect = $derived(canEdit || canPublish || canDelete);

	const query = $derived(readPageListQuery(page.url));
	/** For links, which must not lead to the last search while the results of the next one load. */
	const latest = $derived(readPageListQuery($state.eager(page.url)));
	const list = $derived(await listPages(query));
	const isNarrowed = $derived(
		!!(query.search || query.status || query.layout || query.block || query.index)
	);

	const selection = new Selection(
		() => list.items,
		() => query
	);

	const shown = $derived(selection.rows.filter(({ index }) => index));
	const hidden = $derived(selection.rows.filter(({ index }) => !index));

	let dialog = $state.raw<
		| { type: 'create' }
		| { type: 'heads'; ids: string[] }
		| { type: 'bulk'; action: BulkAction | SearchAction; pages: PageSummary[] }
		| { type: 'duplicate' | 'edit' | 'publish' | 'unpublish' | 'delete'; page: PageSummary }
		| undefined
	>();
	const close = () => (dialog = undefined);

	function filter(changes: Filters) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(pageListPath({ ...query, page: 1, ...changes }), { reset: false });
	}
</script>

{#snippet actions()}
	{#if selection.rows.length}
		<BulkActions
			{selection}
			onpublish={canPublish
				? (pages: PageSummary[]) => (dialog = { type: 'bulk', action: 'publish', pages })
				: undefined}
			onunpublish={canPublish
				? (pages: PageSummary[]) => (dialog = { type: 'bulk', action: 'unpublish', pages })
				: undefined}
			ondelete={canDelete
				? (pages: PageSummary[]) => (dialog = { type: 'bulk', action: 'delete', pages })
				: undefined}
		>
			{#if canEdit}
				<ToolbarButton
					label={m.edit_titles_and_descriptions()}
					Icon={PencilLineIcon}
					onclick={() => (dialog = { type: 'heads', ids: selection.rows.map(({ id }) => id) })}
				/>
				<!-- Only those that change something, as there are many buttons already. -->
			{/if}
			{#if canEdit && hidden.length}
				<ToolbarButton
					label={m.show_in_search()}
					Icon={SearchCheckIcon}
					onclick={() => (dialog = { type: 'bulk', action: 'show', pages: hidden })}
				/>
			{/if}
			{#if canEdit && shown.length}
				<ToolbarButton
					label={m.hide_from_search()}
					Icon={SearchXIcon}
					onclick={() => (dialog = { type: 'bulk', action: 'hide', pages: shown })}
				/>
			{/if}
		</BulkActions>
	{:else if canEdit}
		<Button.Root onclick={() => (dialog = { type: 'create' })}>
			<PlusIcon data-icon="inline-start" />
			{m.new_page()}
		</Button.Root>
	{/if}
{/snippet}

{#snippet filters()}
	<PageFilters {config} filters={query} onchange={filter} />
{/snippet}

<AdminPage title={m.pages()} fill>
	<Toolbar {actions}>
		{#if list.total || isNarrowed}
			<ListSearch
				label={m.search_pages()}
				write={(search: string) => writePageListQuery({ ...query, search, page: 1 })}
			/>
		{/if}
	</Toolbar>
	{#if list.total || isNarrowed}<Toolbar actions={filters} />{/if}

	{#if list.total}
		<TablePanel>
			<Table.Header>
				<Table.Row>
					{#if canSelect}<SelectAll {selection} />{/if}
					<SortHead
						label={m.path()}
						column="path"
						{query}
						write={writePageListQuery}
						start="path"
					/>
					<SortHead
						label={m.title()}
						column="title"
						{query}
						write={writePageListQuery}
						start="path"
						class="max-sm:hidden"
					/>
					<SortHead
						label={m.status()}
						column="status"
						{query}
						write={writePageListQuery}
						start="path"
						class="max-sm:hidden"
					/>
					<SortHead
						label={m.created()}
						column="created"
						{query}
						write={writePageListQuery}
						start="path"
						class="max-lg:hidden"
					/>
					<SortHead
						label={m.updated()}
						column="updated"
						{query}
						write={writePageListQuery}
						start="path"
						class="max-md:hidden"
					/>
					<Table.Head><span class="sr-only">{m.actions()}</span></Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each list.items as item (item.id)}
					<PageRow
						page={item}
						list={latest}
						selected={selection.has(item)}
						onselect={canSelect ? (selected: boolean) => selection.set(item, selected) : undefined}
						onduplicate={() => (dialog = { type: 'duplicate', page: item })}
						onedit={() => (dialog = { type: 'edit', page: item })}
						onpublish={() => (dialog = { type: 'publish', page: item })}
						onunpublish={() => (dialog = { type: 'unpublish', page: item })}
						ondelete={() => (dialog = { type: 'delete', page: item })}
					/>
				{/each}
			</Table.Body>
		</TablePanel>
		<ListPagination
			{list}
			write={(number: number) => writePageListQuery({ ...latest, page: number })}
		/>
	{:else if isNarrowed}
		<p class="text-center text-subhead text-muted-foreground">{m.no_pages_found()}</p>
	{:else}
		<EmptyState.Root>
			<EmptyState.Icon><FileTextIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={2}>{m.no_pages_yet_label()}</EmptyState.Title>
				<EmptyState.Description>{m.create_the_first_page_of_your_site()}</EmptyState.Description>
			</EmptyState.Header>
		</EmptyState.Root>
	{/if}
</AdminPage>

{#if dialog?.type === 'create'}
	<CreatePageDialog {config} list={latest} onclose={close} />
{:else if dialog?.type === 'duplicate'}
	<DuplicatePageDialog {config} page={dialog.page} list={latest} onclose={close} />
{:else if dialog?.type === 'edit'}
	<EditPageDialog {config} page={dialog.page} onclose={close} />
{:else if dialog?.type === 'publish'}
	<PublishDialog page={dialog.page} onclose={close} />
{:else if dialog?.type === 'unpublish'}
	<UnpublishDialog page={dialog.page} onclose={close} />
{:else if dialog?.type === 'delete'}
	<DeletePageDialog page={dialog.page} onclose={close} />
{:else if dialog?.type === 'heads'}
	<HeadsDialog ids={dialog.ids} list={listPages} onclose={close} />
{:else if dialog?.type === 'bulk'}
	<BulkPagesDialog action={dialog.action} pages={dialog.pages} {selection} onclose={close} />
{/if}
