<script lang="ts">
	import { DescriptionList } from '@fykyby/svelte-ui';
	import type { ItemDraft } from '../../core/collections.js';

	let { item }: { item: ItemDraft } = $props();
</script>

<!-- What the CMS knows about an item besides its fields: when it was saved first, such as when a
     visitor sent it, and whose it is, if the app's code says so. -->
<DescriptionList.Root variant="grid">
	<DescriptionList.Item term="Created">
		{item.createdAt.toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' })}
	</DescriptionList.Item>
	{#if item.owner}
		<DescriptionList.Item term="Belongs to">
			{item.owner.name} ({item.owner.email})
		</DescriptionList.Item>
	{/if}
</DescriptionList.Root>
