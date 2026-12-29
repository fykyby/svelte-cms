<script lang="ts">
	import { Button, Command } from '@fykyby/svelte-ui';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import type { CmsConfig } from '../../core/config.js';
	import type { BlockDefinition } from '../../core/definitions.js';

	interface Props {
		config: CmsConfig;
		onadd: (block: BlockDefinition) => void;
		class?: string;
	}

	let { config, onadd, class: className }: Props = $props();

	let open = $state(false);
</script>

<Button.Root variant="outline" class={className} onclick={() => (open = true)}>
	<PlusIcon data-icon="inline-start" /> Add block
</Button.Root>

<Command.Dialog bind:open label="Add block">
	<Command.Input placeholder="Search blocks" />
	<Command.List>
		<Command.Empty>No blocks found.</Command.Empty>
		<Command.Group>
			{#each config.blocks as { definition } (definition.name)}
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
	</Command.List>
</Command.Dialog>
