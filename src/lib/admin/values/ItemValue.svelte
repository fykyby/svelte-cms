<script lang="ts">
	import { Link } from '@fykyby/svelte-ui';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { itemEditorPath } from '../../core/paths.js';
	import { getItemSummary } from '../../remote/admin-collections.remote.js';

	let { collection, id }: { collection: CollectionDefinition; id: string } = $props();

	const item = $derived(await getItemSummary(id));
</script>

{#if item}
	<Link.Root href={itemEditorPath(collection.name, id)}>{item.title}</Link.Root>
{:else}
	<span class="text-muted-foreground">
		This {collection.itemLabel.toLowerCase()} was deleted.
	</span>
{/if}
