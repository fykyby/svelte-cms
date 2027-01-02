<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import type { ItemSummary } from '../../core/collections.js';
	import type { RelationSource } from '../../core/relations.js';
	import FormPanel from '../editor/FormPanel.svelte';
	import RelatedItems from './RelatedItems.svelte';

	interface Props {
		item: ItemSummary;
		/** What can point to the item. */
		sources: RelationSource[];
	}

	/** Everything that points to an item, next to it. */
	let { item, sources }: Props = $props();
</script>

<FormPanel label={m.related_items()}>
	<div class="grid grid-cols-1 gap-8">
		{#each sources as source (source.collection.name + source.path)}
			<RelatedItems {item} {source} />
		{/each}
	</div>
</FormPanel>
