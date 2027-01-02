<script lang="ts">
	import { Button, Heading, Link } from '@fykyby/svelte-ui';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import UnlinkIcon from '@lucide/svelte/icons/unlink';
	import type { BlockDefinition } from '../../core/definitions.js';
	import { sharedBlockPath } from '../../core/paths.js';
	import type { SharedBlockInfo } from '../../core/shared-blocks.js';
	import StatusBadge from '../StatusBadge.svelte';
	import BlockSettingsButton from './BlockSettingsButton.svelte';
	import FormPanel from './FormPanel.svelte';

	interface Props {
		/** Undefined if it was deleted. */
		shared: SharedBlockInfo | undefined;
		/** Undefined if the block is no longer in the config. */
		definition: BlockDefinition | undefined;
		/** Those for this page. */
		settings: Record<string, unknown>;
		/** While the content for the copy is loading. */
		detaching: boolean;
		/** Whether the role can only look at it. */
		readOnly: boolean;
		onsettings: () => void;
		ondetach: () => void;
		/** Adds the same shared block again. */
		onduplicate: (label: string) => void;
		onremove: (label: string) => void;
	}

	/** Takes the place of the form for a shared block, which has its own editor. */
	let {
		shared,
		definition,
		settings,
		detaching,
		readOnly,
		onsettings,
		ondetach,
		onduplicate,
		onremove
	}: Props = $props();

	const label = $derived(shared?.name ?? 'Deleted shared block');
</script>

<FormPanel {label}>
	{#snippet header()}
		<Heading.Root level={2} class="min-w-0 truncate text-headline">{label}</Heading.Root>
		{#if !readOnly}
			<div class="flex flex-wrap gap-3">
				{#if shared && definition}
					<Button.Root
						variant="outline"
						size="sm"
						aria-label="Detach {label}"
						class="max-sm:size-8 max-sm:px-0 max-sm:has-data-[icon=inline-start]:pl-0"
						loading={detaching}
						onclick={ondetach}
					>
						<UnlinkIcon data-icon="inline-start" /> <span class="max-sm:sr-only">Detach</span>
					</Button.Root>
				{/if}
				{#if definition}
					<BlockSettingsButton {label} {definition} {settings} onclick={onsettings} />
				{/if}
				{#if shared && definition}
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
	<div class="grid justify-items-start gap-4">
		{#if !shared}
			<p class="text-muted-foreground">
				This shared block no longer exists, so visitors don't see it. Remove it from the page.
			</p>
		{:else if !definition}
			<p class="text-muted-foreground">
				The site no longer has this kind of block, so visitors don't see it.
			</p>
		{:else}
			<StatusBadge status={shared.status} />
			<p class="text-muted-foreground">
				This {definition.label} block is shared: its content is the same on every page that has it.
				{#if shared.status === 'draft'}
					It goes live together with the first page you publish it on.
				{/if}
				Detach it to give this page a copy of its own.
				{#if Object.keys(definition.settings).length}
					Its settings are only for this page.
				{/if}
			</p>
			<Link.Root href={sharedBlockPath(shared.id)}>Edit shared block</Link.Root>
		{/if}
	</div>
</FormPanel>
