<script lang="ts">
	import type { ItemDraft } from '../../core/collections.js';
	import FormField from '../FormField.svelte';

	/**
	 * What the CMS knows about an item besides its fields: when it was saved first, such as when a visitor
	 * sent it, and whose it is, if the app's code says so.
	 */
	let { item }: { item: ItemDraft } = $props();
</script>

<div class={['grid grid-cols-1 gap-6', item.owner && 'sm:grid-cols-2']}>
	<FormField
		label="Created"
		value={item.createdAt.toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' })}
		readonly
	/>
	{#if item.owner}
		<FormField label="Belongs to" value="{item.owner.name} ({item.owner.email})" readonly />
	{/if}
</div>
