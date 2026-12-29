<script lang="ts">
	import { error } from '@sveltejs/kit';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { getItemDraft } from '../../remote/admin-collections.remote.js';
	import ItemEditor from './ItemEditor.svelte';

	let { collection, id }: { collection: CollectionDefinition; id: string } = $props();

	const item = $derived(await getItemDraft(id));
</script>

{#if item.collection !== collection.name}
	{error(404, 'Item not found')}
{:else}
	{#key item.id}
		<ItemEditor {collection} {item} />
	{/key}
{/if}
