<script lang="ts">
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
	noun={{ one: collection.itemLabel.toLowerCase(), many: collection.label.toLowerCase() }}
	remote={REMOTES[action]}
	list={listItems}
	{selection}
	{onclose}
>
	{#if action === 'publish'}
		They show up in lists, and everyone will be able to open those that have an address. For those
		that are live, the saved draft takes the place of what visitors see now.
	{:else if action === 'unpublish'}
		Visitors can't open them or see them in lists until you publish them again. Your saved drafts
		stay.
	{:else if places}
		They are used in {places}, and will disappear from there at once, links to them included. You
		can't undo this.
	{:else}
		They are removed, with their content. You can't undo this.
	{/if}
</BulkDialog>
