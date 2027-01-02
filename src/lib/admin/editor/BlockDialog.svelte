<script lang="ts">
	import { Command } from '@fykyby/svelte-ui';
	import type { Snippet } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import { getLabel } from '../../core/labels.js';
	import type { BlockDefinition } from '../../core/definitions.js';

	interface Props {
		open: boolean;
		label: string;
		/** The blocks to choose from. */
		blocks: BlockDefinition[];
		/** Above the blocks, if there is something else to choose below them. */
		heading?: string;
		onselect: (block: BlockDefinition) => void;
		/** What else can be chosen. Gets what is typed in the search. */
		children?: Snippet<[string]>;
	}

	let { open = $bindable(), label, blocks, heading, onselect, children }: Props = $props();

	let search = $state('');
	// When it opens instead of when it closes, as the list would change while it fades out.
	$effect.pre(() => {
		if (open) search = '';
	});
</script>

<!-- Where editors choose which block to make, with a search. -->
<Command.Dialog bind:open {label}>
	<Command.Input placeholder={m.search_blocks()} bind:value={search} />
	<Command.List>
		<Command.Empty>{m.no_blocks_found()}</Command.Empty>
		<Command.Group {heading}>
			{#each blocks as block (block.name)}
				<Command.Item
					value={block.name}
					keywords={[getLabel(block)]}
					onSelect={() => {
						open = false;
						onselect(block);
					}}
				>
					{getLabel(block)}
				</Command.Item>
			{/each}
		</Command.Group>
		{@render children?.(search)}
	</Command.List>
</Command.Dialog>
