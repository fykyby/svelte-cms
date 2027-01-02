<script lang="ts">
	import { Button, Heading } from '@fykyby/svelte-ui';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import Share2Icon from '@lucide/svelte/icons/share-2';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import type { CmsConfig } from '../../core/config.js';
	import { omitConnected } from '../../core/connections.js';
	import type { BlockDefinition, CollectionDefinition } from '../../core/definitions.js';
	import { readFields } from '../../core/fields.js';
	import FieldValues from '../values/FieldValues.svelte';
	import BlockSettingsButton from './BlockSettingsButton.svelte';
	import { canShare, type FieldIssues, type OwnBlock } from './editor-state.svelte.js';
	import FieldsForm from './FieldsForm.svelte';
	import FormPanel from './FormPanel.svelte';

	interface Props {
		config: CmsConfig;
		block: OwnBlock;
		/** Undefined if the block is no longer in the config. */
		definition: BlockDefinition | undefined;
		/** The one whose items the page shows. */
		collection: CollectionDefinition | undefined;
		issues: FieldIssues;
		/** Whether the role can only look at it. */
		readOnly: boolean;
		onsettings: () => void;
		/** Left out if the role can't share blocks. */
		onshare?: () => void;
		onduplicate: (label: string) => void;
		onremove: (label: string) => void;
	}

	let {
		config,
		block = $bindable(),
		definition,
		collection,
		issues,
		readOnly,
		onsettings,
		onshare,
		onduplicate,
		onremove
	}: Props = $props();

	const label = $derived(definition?.label ?? block.type);
</script>

<FormPanel {label}>
	{#snippet header()}
		<Heading.Root level={2} class="min-w-0 truncate text-headline">{label}</Heading.Root>
		{#if !readOnly}
			<div class="flex flex-wrap gap-3">
				{#if onshare && canShare(definition, block)}
					<Button.Root
						variant="outline"
						size="sm"
						aria-label="Share {label}"
						class="max-sm:size-8 max-sm:px-0 max-sm:has-data-[icon=inline-start]:pl-0"
						onclick={onshare}
					>
						<Share2Icon data-icon="inline-start" /> <span class="max-sm:sr-only">Share</span>
					</Button.Root>
				{/if}
				{#if definition}
					<BlockSettingsButton
						{label}
						{definition}
						settings={block.settings}
						onclick={onsettings}
					/>
					<Button.Root
						variant="outline"
						size="sm"
						aria-label="Duplicate {label}"
						class="max-sm:size-8 max-sm:px-0 max-sm:has-data-[icon=inline-start]:pl-0"
						onclick={() => onduplicate(label)}
					>
						<CopyIcon data-icon="inline-start" /> <span class="max-sm:sr-only">Duplicate</span>
					</Button.Root>
				{/if}
				<Button.Root
					variant="outline"
					size="sm"
					aria-label="Remove {label}"
					class="max-sm:size-8 max-sm:px-0 max-sm:has-data-[icon=inline-start]:pl-0"
					onclick={() => onremove(label)}
				>
					<TrashIcon data-icon="inline-start" /> <span class="max-sm:sr-only">Remove</span>
				</Button.Root>
			</div>
		{/if}
	{/snippet}
	{#if definition && readOnly}
		<!-- What is connected comes from elsewhere, so there is nothing typed to show. -->
		<FieldValues
			fields={omitConnected(definition.fields, block.connections)}
			values={readFields(definition.fields, block.data)}
		/>
	{:else if definition}
		<FieldsForm
			fields={definition.fields}
			bind:values={block.data}
			{issues}
			{config}
			{collection}
			bind:connections={block.connections}
		/>
	{:else}
		<p class="text-muted-foreground">
			The site no longer has this block, so visitors don't see it. Its content is kept until you
			remove it.
		</p>
	{/if}
</FormPanel>
