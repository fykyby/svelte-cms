<script lang="ts">
	import { Button, EmptyState, Table } from '@fykyby/svelte-ui';
	import FileTextIcon from '@lucide/svelte/icons/file-text';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { page } from '$app/state';
	import type { CmsConfig } from '../../core/config.js';
	import { readPageNumber } from '../../core/pagination.js';
	import type { PageSummary } from '../../core/page-settings.js';
	import { listPages } from '../../remote/admin-pages.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import ListPagination from '../ListPagination.svelte';
	import CreatePageDialog from './CreatePageDialog.svelte';
	import DeletePageDialog from './DeletePageDialog.svelte';
	import EditPageDialog from './EditPageDialog.svelte';
	import PageRow from './PageRow.svelte';
	import PublishDialog from './PublishDialog.svelte';
	import UnpublishDialog from './UnpublishDialog.svelte';

	let { config }: { config: CmsConfig } = $props();

	const list = $derived(await listPages({ page: readPageNumber(page.url) }));

	let dialog = $state.raw<
		| { type: 'create' }
		| { type: 'edit' | 'publish' | 'unpublish' | 'delete'; page: PageSummary }
		| undefined
	>();
	const close = () => (dialog = undefined);
</script>

{#snippet actions()}
	<Button.Root onclick={() => (dialog = { type: 'create' })}>
		<PlusIcon data-icon="inline-start" /> New page
	</Button.Root>
{/snippet}

<AdminPage title="Pages" {actions}>
	{#if list.total}
		<div class="overflow-hidden rounded-card glass">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>Path</Table.Head>
						<Table.Head class="max-sm:hidden">Status</Table.Head>
						<Table.Head><span class="sr-only">Actions</span></Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each list.items as item (item.id)}
						<PageRow
							page={item}
							listPage={list.page}
							onedit={() => (dialog = { type: 'edit', page: item })}
							onpublish={() => (dialog = { type: 'publish', page: item })}
							onunpublish={() => (dialog = { type: 'unpublish', page: item })}
							ondelete={() => (dialog = { type: 'delete', page: item })}
						/>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
		<ListPagination {list} />
	{:else}
		<EmptyState.Root>
			<EmptyState.Icon><FileTextIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={2}>No pages yet</EmptyState.Title>
				<EmptyState.Description>Create the first page of your site.</EmptyState.Description>
			</EmptyState.Header>
		</EmptyState.Root>
	{/if}
</AdminPage>

{#if dialog?.type === 'create'}
	<CreatePageDialog {config} listPage={list.page} onclose={close} />
{:else if dialog?.type === 'edit'}
	<EditPageDialog {config} page={dialog.page} onclose={close} />
{:else if dialog?.type === 'publish'}
	<PublishDialog page={dialog.page} onclose={close} />
{:else if dialog?.type === 'unpublish'}
	<UnpublishDialog page={dialog.page} onclose={close} />
{:else if dialog?.type === 'delete'}
	<DeletePageDialog page={dialog.page} onclose={close} />
{/if}
