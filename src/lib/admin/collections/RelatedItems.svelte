<script lang="ts">
	import { Button, Heading, ItemList } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { getItemNoun, getItemsNoun } from '../../core/labels.js';
	import type { ItemSummary } from '../../core/collections.js';
	import { collectionPath, itemEditorPath } from '../../core/paths.js';
	import type { RelationSource } from '../../core/relations.js';
	import { listItems } from '../../remote/admin-collections.remote.js';
	import { getAccess } from '../access.js';
	import StatusBadge from '../StatusBadge.svelte';
	import RelateDialog from './RelateDialog.svelte';

	interface Props {
		/** The item that the others point to. */
		item: ItemSummary;
		/** The relation they do it with. */
		source: RelationSource;
	}

	/** How many are listed here. The rest is in the list of their own collection. */
	const SHOWN = 5;

	/** The items whose relation points to an item, such as the posts of a category. */
	let { item, source }: Props = $props();

	const access = getAccess();
	const collection = $derived(source.collection);
	const filters = $derived({ [source.path]: item.id });
	const list = $derived(
		await listItems({ collection: collection.name, search: '', page: 1, filters })
	);
	const noun = $derived(source.field.unique ? getItemNoun(collection) : getItemsNoun(collection));
	/** An entry in a list has other fields, which can only be filled in there. */
	const canChoose = $derived(
		!source.path.includes('.') && !collection.readOnly && access.canUseItems(collection, 'edit')
	);

	let choosing = $state(false);
</script>

<section aria-label={source.label} class="grid grid-cols-1 gap-4">
	<Heading.Root level={2} class="flex items-baseline gap-2 text-headline">
		<span class="min-w-0 truncate">{source.label}</span>
		<span class="text-subhead font-normal text-muted-foreground tabular-nums">{list.total}</span>
	</Heading.Root>
	<div class="flex flex-wrap gap-2 empty:hidden">
		{#if canChoose}
			<Button.Root
				variant="outline"
				size="sm"
				aria-label={m.choose_label({ label: source.label })}
				onclick={() => (choosing = true)}
			>
				{m.choose_noun({ noun })}
			</Button.Root>
		{/if}
		{#if list.total}
			<Button.Root
				variant="ghost"
				size="sm"
				href={collectionPath(collection.name, { filters })}
				aria-label={m.show_all_in({ label: source.label })}
			>
				{list.total > 1 ? m.show_all_count({ count: list.total }) : m.show_in_list()}
			</Button.Root>
		{/if}
	</div>
	{#if list.total}
		<!-- The titles are underlined, so rules between them would be too much. -->
		<ItemList.Root class="divide-y-0">
			{#each list.items.slice(0, SHOWN) as related (related.id)}
				<ItemList.Item class="py-1.5">
					<ItemList.Content>
						<ItemList.Title
							href={itemEditorPath(collection.name, related.id, { filters })}
							class="truncate"
						>
							{related.title}
						</ItemList.Title>
					</ItemList.Content>
					{#if related.status !== 'published' && !collection.private}
						<ItemList.Actions><StatusBadge status={related.status} /></ItemList.Actions>
					{/if}
				</ItemList.Item>
			{/each}
		</ItemList.Root>
	{:else}
		<p class="text-subhead text-muted-foreground">{m.nothing_here_yet()}</p>
	{/if}
</section>

{#if choosing}
	<RelateDialog
		{item}
		{source}
		holders={list.items.map(({ id }) => id)}
		onclose={() => (choosing = false)}
	/>
{/if}
