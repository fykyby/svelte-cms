<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import type { SharedBlockSummary } from '../../core/shared-blocks.js';
	import {
		deleteSharedBlocks,
		listSharedBlocks,
		publishSharedBlocks
	} from '../../remote/admin-shared-blocks.remote.js';
	import BulkDialog from '../bulk/BulkDialog.svelte';
	import type { Selection } from '../bulk/selection.svelte.js';

	interface Props {
		action: 'publish' | 'delete';
		blocks: SharedBlockSummary[];
		selection: Selection<SharedBlockSummary>;
		onclose: () => void;
	}

	let { action, blocks, selection, onclose }: Props = $props();
</script>

<BulkDialog
	{action}
	rows={blocks}
	noun={{ one: m.noun_shared_block(), many: m.noun_shared_blocks() }}
	remote={action === 'publish' ? publishSharedBlocks : deleteSharedBlocks}
	list={listSharedBlocks}
	{selection}
	{onclose}
>
	{#if action === 'publish'}
		{m.this_changes_all_live_pages_that_have()}
	{:else}
		{m.the_blocks_and_their_content_are_removed()}
	{/if}
</BulkDialog>
