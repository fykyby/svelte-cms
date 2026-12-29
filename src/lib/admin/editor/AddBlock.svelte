<script lang="ts">
	import { Button, Command } from '@fykyby/svelte-ui';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { findBlock, type CmsConfig } from '../../core/config.js';
	import { fitsPage } from '../../core/content.js';
	import type { BlockDefinition } from '../../core/definitions.js';
	import type { SharedBlockInfo } from '../../core/shared-blocks.js';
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
	let search = $state('');

	const blocks = $derived(
		config.blocks.filter(({ definition }) => fitsPage(definition, collection))
	);
	const describe = (type: string) => findBlock(config, type)?.definition.label ?? type;

	function addShared(shared: SharedBlockInfo) {
		open = false;
		onaddshared(shared);
	}
</script>

<Button.Root
	variant="outline"
	class={className}
	onclick={() => {
		search = '';
		open = true;
	}}
>
	<PlusIcon data-icon="inline-start" /> Add block
</Button.Root>

<Command.Dialog bind:open label="Add block">
	<Command.Input placeholder="Search blocks" bind:value={search} />
	<Command.List>
		<Command.Empty>No blocks found.</Command.Empty>
		<Command.Group heading="New">
			{#each blocks as { definition } (definition.name)}
				<Command.Item
					value={definition.name}
					keywords={[definition.label]}
					onSelect={() => {
						open = false;
						onadd(definition);
					}}
				>
					{definition.label}
				</Command.Item>
			{/each}
		</Command.Group>
		<svelte:boundary>
			<SharedBlockItems {search} {describe} onselect={addShared} />
			{#snippet pending()}{/snippet}
			{#snippet failed()}
				<p class="px-5 py-3 text-subhead text-muted-foreground">
					The shared blocks could not be loaded.
				</p>
			{/snippet}
		</svelte:boundary>
	</Command.List>
</Command.Dialog>
