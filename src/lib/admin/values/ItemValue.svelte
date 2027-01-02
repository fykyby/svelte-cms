<script lang="ts">
	import { Link } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { getItemNoun } from '../../core/labels.js';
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
		{m.this_item_was_deleted({ itemNoun: getItemNoun(collection) })}
	</span>
{/if}
