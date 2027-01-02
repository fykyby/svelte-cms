<script lang="ts">
	import { EmptyState, Link, Table } from '@fykyby/svelte-ui';
	import DatabaseIcon from '@lucide/svelte/icons/database';
	import { m } from '../../paraglide/messages.js';
	import { collectionPath } from '../../core/paths.js';
	import { listCollections } from '../../remote/admin-collections.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import TablePanel from '../table/TablePanel.svelte';

	const collections = $derived(await listCollections());
</script>

<AdminPage title={m.collections()} fill>
	{#if collections.length}
		<TablePanel>
			<Table.Header>
				<Table.Row>
					<Table.Head>{m.name()}</Table.Head>
					<Table.Head class="max-sm:hidden">{m.page()}</Table.Head>
					<Table.Head class="text-right">{m.items_title()}</Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each collections as { name, label, items, path, isPrivate } (name)}
					<Table.Row>
						<Table.Cell class="w-full max-w-0">
							<!-- As tall as the button in the rows of other tables. -->
							<div class="flex min-h-10 items-center">
								<Link.Root
									href={collectionPath(name)}
									variant="subtle"
									class="truncate font-medium"
								>
									{label}
								</Link.Root>
							</div>
						</Table.Cell>
						<Table.Cell class="max-sm:hidden">
							{isPrivate ? m.private_badge() : (path ?? m.none_page())}
						</Table.Cell>
						<Table.Cell class="text-right tabular-nums">{items}</Table.Cell>
					</Table.Row>
				{/each}
			</Table.Body>
		</TablePanel>
	{:else}
		<EmptyState.Root>
			<EmptyState.Icon><DatabaseIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={2}>{m.no_collections()}</EmptyState.Title>
				<EmptyState.Description>
					{m.collections_such_as_posts_are_defined_in()}
				</EmptyState.Description>
			</EmptyState.Header>
		</EmptyState.Root>
	{/if}
</AdminPage>
