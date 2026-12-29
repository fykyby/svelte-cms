<script lang="ts">
	import { Button, EmptyState, Table } from '@fykyby/svelte-ui';
	import FileTextIcon from '@lucide/svelte/icons/file-text';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import type { CmsConfig } from '../../core/config.js';
	import type { PageSummary } from '../../core/page-settings.js';
	import { listPages } from '../../remote/admin-pages.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import CreatePageDialog from './CreatePageDialog.svelte';
	import DeletePageDialog from './DeletePageDialog.svelte';
	import EditPageDialog from './EditPageDialog.svelte';
	import PageRow from './PageRow.svelte';
	import UnpublishDialog from './UnpublishDialog.svelte';

	let { config }: { config: CmsConfig } = $props();

	const pages = $derived(await listPages());

	let dialog = $state.raw<
		{ type: 'create' } | { type: 'edit' | 'unpublish' | 'delete'; page: PageSummary } | undefined
	>();
	const close = () => (dialog = undefined);
</script>

{#snippet createButton()}
	<Button.Root onclick={() => (dialog = { type: 'create' })}>
		<PlusIcon data-icon="inline-start" /> New page
	</Button.Root>
{/snippet}

<AdminPage title="Pages" actions={pages.length ? createButton : undefined}>
	{#if pages.length}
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
					{#each pages as page (page.id)}
						<PageRow
							{page}
							onedit={() => (dialog = { type: 'edit', page })}
							onunpublish={() => (dialog = { type: 'unpublish', page })}
							ondelete={() => (dialog = { type: 'delete', page })}
						/>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
	{:else}
		<EmptyState.Root>
			<EmptyState.Icon><FileTextIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={2}>No pages yet</EmptyState.Title>
				<EmptyState.Description>Create the first page of your site.</EmptyState.Description>
			</EmptyState.Header>
			<EmptyState.Actions>{@render createButton()}</EmptyState.Actions>
		</EmptyState.Root>
	{/if}
</AdminPage>

{#if dialog?.type === 'create'}
	<CreatePageDialog {config} onclose={close} />
{:else if dialog?.type === 'edit'}
	<EditPageDialog {config} page={dialog.page} onclose={close} />
{:else if dialog?.type === 'unpublish'}
	<UnpublishDialog page={dialog.page} onclose={close} />
{:else if dialog?.type === 'delete'}
	<DeletePageDialog page={dialog.page} onclose={close} />
{/if}
