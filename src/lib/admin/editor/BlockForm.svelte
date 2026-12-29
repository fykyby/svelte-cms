<script lang="ts">
	import { Button, Card, Heading } from '@fykyby/svelte-ui';
	import Share2Icon from '@lucide/svelte/icons/share-2';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import type { BlockDefinition } from '../../core/definitions.js';
	import type { FieldIssues, OwnBlock } from './editor-state.svelte.js';
	import FieldsForm from './FieldsForm.svelte';

	interface Props {
		block: OwnBlock;
		/** Undefined if the block is no longer in the config. */
		definition: BlockDefinition | undefined;
		issues: FieldIssues;
		onshare: () => void;
		onremove: (label: string) => void;
	}

	let { block = $bindable(), definition, issues, onshare, onremove }: Props = $props();

	const label = $derived(definition?.label ?? block.type);
</script>

<section aria-label={label}>
	<Card.Root>
		<div class="flex items-center justify-between gap-3 px-(--card-padding)">
			<Heading.Root level={2} class="min-w-0 truncate text-headline">{label}</Heading.Root>
			<div class="flex shrink-0 gap-3">
				{#if definition}
					<Button.Root variant="outline" size="sm" aria-label="Share {label}" onclick={onshare}>
						<Share2Icon data-icon="inline-start" /> Share
					</Button.Root>
				{/if}
				<Button.Root
					variant="outline"
					size="sm"
					aria-label="Remove {label}"
					onclick={() => onremove(label)}
				>
					<TrashIcon data-icon="inline-start" /> Remove
				</Button.Root>
			</div>
		</div>
		<div class="px-(--card-padding)">
			{#if definition}
				<FieldsForm fields={definition.fields} bind:values={block.data} {issues} />
			{:else}
				<p class="text-muted-foreground">
					The site no longer has this block, so visitors don't see it. Its content is kept until you
					remove it.
				</p>
			{/if}
		</div>
	</Card.Root>
</section>
