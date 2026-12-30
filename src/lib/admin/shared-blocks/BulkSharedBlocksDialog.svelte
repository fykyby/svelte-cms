<script lang="ts">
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
	noun={{ one: 'shared block', many: 'shared blocks' }}
	remote={action === 'publish' ? publishSharedBlocks : deleteSharedBlocks}
	list={listSharedBlocks}
	{selection}
	{onclose}
>
	{#if action === 'publish'}
		This changes all live pages that have them.
	{:else}
		The blocks and their content are removed, apart from those that a page still has. You can't undo
		this.
	{/if}
</BulkDialog>
