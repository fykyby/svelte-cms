<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { findBlock, type CmsConfig } from '../../core/config.js';
	import { fitsPage } from '../../core/content.js';
	import type { BlockDefinition } from '../../core/definitions.js';
	import type { SharedBlockInfo } from '../../core/shared-blocks.js';
	import BlockDialog from './BlockDialog.svelte';
	import SharedBlockItems from './SharedBlockItems.svelte';

	interface Props {
		config: CmsConfig;
		/** The collection whose items the page shows. */
		collection: string | null;
		onadd: (block: BlockDefinition) => void;
		onaddshared: (shared: SharedBlockInfo) => void;
		class?: string;
	}

	let { config, collection, onadd, onaddshared, class: className }: Props = $props();

	let open = $state(false);

	const blocks = $derived(
		config.blocks
			.map(({ definition }) => definition)
			.filter((definition) => fitsPage(definition, collection))
	);
	const describe = (type: string) => findBlock(config, type)?.definition.label ?? type;

	function addShared(shared: SharedBlockInfo) {
		open = false;
		onaddshared(shared);
	}
</script>

<Button.Root variant="outline" class={className} onclick={() => (open = true)}>
	<PlusIcon data-icon="inline-start" /> Add block
</Button.Root>

<BlockDialog bind:open label="Add block" heading="New" {blocks} onselect={onadd}>
	{#snippet children(search: string)}
		<svelte:boundary>
			<SharedBlockItems {search} {describe} onselect={addShared} />
			{#snippet pending()}{/snippet}
			{#snippet failed()}
				<p class="px-5 py-3 text-subhead text-muted-foreground">
					The shared blocks could not be loaded.
				</p>
			{/snippet}
		</svelte:boundary>
	{/snippet}
</BlockDialog>
