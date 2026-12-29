<script lang="ts">
	import { Button, EmptyState, Table } from '@fykyby/svelte-ui';
	import DatabaseIcon from '@lucide/svelte/icons/database';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { page } from '$app/state';
	import type { ItemSummary } from '../../core/collections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { readListQuery } from '../../core/pagination.js';
	import { COLLECTIONS_PATH } from '../../core/paths.js';
	import { listItems } from '../../remote/admin-collections.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import ListPagination from '../ListPagination.svelte';
	import ListSearch from '../ListSearch.svelte';
	import Toolbar from '../Toolbar.svelte';
	import CreateItemDialog from './CreateItemDialog.svelte';
	import DeleteItemDialog from './DeleteItemDialog.svelte';
	import ItemRow from './ItemRow.svelte';
	import MoveItemDialog from './MoveItemDialog.svelte';
	import PublishItemDialog from './PublishItemDialog.svelte';
	import UnpublishItemDialog from './UnpublishItemDialog.svelte';

	let { collection }: { collection: CollectionDefinition } = $props();

	const query = $derived(readListQuery(page.url));
	const list = $derived(await listItems({ collection: collection.name, ...query }));
	const opened = $derived({ search: query.search, page: list.page });
	const noun = $derived(collection.itemLabel.toLowerCase());

	let dialog = $state.raw<
		| { type: 'create' }
		| { type: 'move' | 'publish' | 'unpublish' | 'delete'; item: ItemSummary }
		| undefined
	>();
	const close = () => (dialog = undefined);
</script>

{#snippet actions()}
	<Button.Root onclick={() => (dialog = { type: 'create' })}>
		<PlusIcon data-icon="inline-start" /> New {noun}
	</Button.Root>
{/snippet}

<AdminPage title={collection.label} back={{ href: COLLECTIONS_PATH, label: 'Back to collections' }}>
	<Toolbar {actions}>
		{#if list.total || query.search}<ListSearch label="Search {collection.label}" />{/if}
	</Toolbar>

	{#if list.total}
		<div class="overflow-hidden rounded-card glass">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>Title</Table.Head>
						<Table.Head class="max-sm:hidden">Slug</Table.Head>
						<Table.Head class="max-sm:hidden">Status</Table.Head>
						<Table.Head><span class="sr-only">Actions</span></Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each list.items as item (item.id)}
						<ItemRow
							{item}
							collection={collection.name}
							list={opened}
							onmove={() => (dialog = { type: 'move', item })}
							onpublish={() => (dialog = { type: 'publish', item })}
							onunpublish={() => (dialog = { type: 'unpublish', item })}
							ondelete={() => (dialog = { type: 'delete', item })}
						/>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
		<ListPagination {list} search={query.search} />
	{:else if query.search}
		<p class="text-center text-subhead text-muted-foreground">Nothing found.</p>
	{:else}
		<EmptyState.Root>
			<EmptyState.Icon><DatabaseIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={2}>Nothing here yet</EmptyState.Title>
				<EmptyState.Description>Create the first {noun}.</EmptyState.Description>
			</EmptyState.Header>
		</EmptyState.Root>
	{/if}
</AdminPage>

{#if dialog?.type === 'create'}
	<CreateItemDialog {collection} list={opened} onclose={close} />
{:else if dialog?.type === 'move'}
	<MoveItemDialog item={dialog.item} onclose={close} />
{:else if dialog?.type === 'publish'}
	<PublishItemDialog item={dialog.item} onclose={close} />
{:else if dialog?.type === 'unpublish'}
	<UnpublishItemDialog item={dialog.item} onclose={close} />
{:else if dialog?.type === 'delete'}
	<DeleteItemDialog item={dialog.item} onclose={close} />
{/if}
