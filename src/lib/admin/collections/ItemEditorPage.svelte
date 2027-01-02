<script lang="ts">
	import { error } from '@sveltejs/kit';
	import { m } from '../../paraglide/messages.js';
	import type { CmsConfig } from '../../core/config.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { getItemDraft } from '../../remote/admin-collections.remote.js';
	import ItemEditor from './ItemEditor.svelte';
	import ItemView from './ItemView.svelte';

	interface Props {
		config: CmsConfig;
		collection: CollectionDefinition;
		id: string;
	}

	let { config, collection, id }: Props = $props();

	const item = $derived(await getItemDraft(id));
</script>

{#if item.collection !== collection.name}
	{error(404, m.item_not_found())}
{:else if collection.readOnly}
	<ItemView {config} {collection} {item} />
{:else}
	<ItemEditor {config} {collection} {item} />
{/if}
