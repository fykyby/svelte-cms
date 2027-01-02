<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import { getItemNoun, getItemsNoun } from '../../core/labels.js';
	import type { ItemSummary } from '../../core/collections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { describeUsage } from '../../core/usage.js';
	import {
		deleteItems,
		getItemUsage,
		listItems,
		publishItems,
		unpublishItems
	} from '../../remote/admin-collections.remote.js';
	import type { BulkAction } from '../bulk/bulk-action.js';
	import BulkDialog from '../bulk/BulkDialog.svelte';
	import type { Selection } from '../bulk/selection.svelte.js';

	interface Props {
		action: BulkAction;
		collection: CollectionDefinition;
		items: ItemSummary[];
		selection: Selection<ItemSummary>;
		onclose: () => void;
	}

	let { action, collection, items, selection, onclose }: Props = $props();

	const REMOTES = { publish: publishItems, unpublish: unpublishItems, delete: deleteItems };

	const places = $derived(
		action === 'delete' ? describeUsage(await getItemUsage(items.map(({ id }) => id))) : ''
	);
</script>

<BulkDialog
	{action}
	rows={items.map(({ id, title }) => ({ id, name: title }))}
	noun={{ one: getItemNoun(collection), many: getItemsNoun(collection) }}
	remote={REMOTES[action]}
	list={listItems}
	{selection}
	{onclose}
>
	{#if action === 'publish'}
		{m.they_show_up_in_lists_and_everyone()}
	{:else if action === 'unpublish'}
		{m.visitors_cant_open_them_or_see_them()}
	{:else if places}
		{m.they_are_used_in_and_will_disappear({ places })}
	{:else}
		{m.they_are_removed_with_their_content_you()}
	{/if}
</BulkDialog>
