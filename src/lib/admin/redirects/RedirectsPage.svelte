<script lang="ts">
	import { Button, EmptyState, Table } from '@fykyby/svelte-ui';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import SignpostIcon from '@lucide/svelte/icons/signpost';
	import { page } from '$app/state';
	import { readPageNumber } from '../../core/pagination.js';
	import type { RedirectSummary } from '../../core/redirects.js';
	import { listRedirects } from '../../remote/admin-redirects.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import ListPagination from '../ListPagination.svelte';
	import DeleteRedirectDialog from './DeleteRedirectDialog.svelte';
	import RedirectDialog from './RedirectDialog.svelte';
	import RedirectRow from './RedirectRow.svelte';

	const list = $derived(await listRedirects({ page: readPageNumber(page.url) }));

	let dialog = $state.raw<
		{ type: 'create' } | { type: 'edit' | 'delete'; redirect: RedirectSummary } | undefined
	>();
	const close = () => (dialog = undefined);
</script>

{#snippet actions()}
	<Button.Root onclick={() => (dialog = { type: 'create' })}>
		<PlusIcon data-icon="inline-start" /> New redirect
	</Button.Root>
{/snippet}

<AdminPage title="Redirects" {actions}>
	{#if list.total}
		<div class="overflow-hidden rounded-card glass">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>From</Table.Head>
						<Table.Head class="max-sm:hidden">To</Table.Head>
						<Table.Head><span class="sr-only">Actions</span></Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each list.items as redirect (redirect.id)}
						<RedirectRow
							{redirect}
							onedit={() => (dialog = { type: 'edit', redirect })}
							ondelete={() => (dialog = { type: 'delete', redirect })}
						/>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
		<ListPagination {list} />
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
{/if}
