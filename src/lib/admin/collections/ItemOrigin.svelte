<script lang="ts">
	import { DescriptionList } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import type { ItemDraft } from '../../core/collections.js';
	import SavedDates from '../SavedDates.svelte';

	/**
	 * What the CMS knows about an item besides its fields: when it was created, such as when a visitor
	 * sent it, when it was updated, and whose it is, if the app's code says so.
	 */
	let { item }: { item: ItemDraft } = $props();
</script>

<SavedDates
	createdAt={item.createdAt}
	updatedAt={item.updatedAt}
	liveUpdatedAt={item.liveUpdatedAt}
>
	{#if item.owner}
		<DescriptionList.Item term={m.belongs_to()}>
			{item.owner.name} ({item.owner.email})
		</DescriptionList.Item>
	{/if}
</SavedDates>
