<script lang="ts">
	import { Button, Card, Heading } from '@fykyby/svelte-ui';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import type { BlockDefinition } from '../../core/definitions.js';
	import type { EditorBlock, FieldIssues } from './editor-state.svelte.js';
	import FieldsForm from './FieldsForm.svelte';

	interface Props {
		block: EditorBlock;
		/** Undefined if the block is no longer in the config. */
		definition: BlockDefinition | undefined;
		issues: FieldIssues;
		onremove: () => void;
	}

	let { block = $bindable(), definition, issues, onremove }: Props = $props();

	const label = $derived(definition?.label ?? block.type);
</script>

<section aria-label={label}>
	<Card.Root>
		<div class="flex items-center justify-between gap-3 px-(--card-padding)">
			<Heading.Root level={2} class="min-w-0 truncate text-headline">{label}</Heading.Root>
			<Button.Root variant="outline" size="sm" aria-label="Remove {label}" onclick={onremove}>
				<TrashIcon data-icon="inline-start" /> Remove
			</Button.Root>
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
