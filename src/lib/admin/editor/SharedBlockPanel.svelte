<script lang="ts">
	import { Button, Heading, Link } from '@fykyby/svelte-ui';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import UnlinkIcon from '@lucide/svelte/icons/unlink';
	import { m } from '../../paraglide/messages.js';
	import { getLabel } from '../../core/labels.js';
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

	const label = $derived(shared?.name ?? m.deleted_shared_block());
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
						aria-label={m.detach_label({ label })}
						class="max-sm:size-8 max-sm:px-0 max-sm:has-data-[icon=inline-start]:pl-0"
						loading={detaching}
						onclick={ondetach}
					>
						<UnlinkIcon data-icon="inline-start" /> <span class="max-sm:sr-only">{m.detach()}</span>
					</Button.Root>
				{/if}
				{#if definition}
					<BlockSettingsButton {label} {definition} {settings} onclick={onsettings} />
				{/if}
				{#if shared && definition}
					<Button.Root
						variant="outline"
						size="sm"
						aria-label={m.duplicate_label_4({ label })}
						class="max-sm:size-8 max-sm:px-0 max-sm:has-data-[icon=inline-start]:pl-0"
						onclick={() => onduplicate(label)}
					>
						<CopyIcon data-icon="inline-start" />
						<span class="max-sm:sr-only">{m.duplicate_label()}</span>
					</Button.Root>
				{/if}
				<Button.Root
					variant="outline"
					size="sm"
					aria-label={m.remove_named({ label })}
					class="max-sm:size-8 max-sm:px-0 max-sm:has-data-[icon=inline-start]:pl-0"
					onclick={() => onremove(label)}
				>
					<TrashIcon data-icon="inline-start" /> <span class="max-sm:sr-only">{m.remove()}</span>
				</Button.Root>
			</div>
		{/if}
	{/snippet}
	<div class="grid justify-items-start gap-4">
		{#if !shared}
			<p class="text-muted-foreground">
				{m.this_shared_block_no_longer_exists_so()}
			</p>
		{:else if !definition}
			<p class="text-muted-foreground">
				{m.the_site_no_longer_has_this_kind()}
			</p>
		{:else}
			<StatusBadge status={shared.status} />
			<p class="text-muted-foreground">
				{m.this_block_is_shared_its_content_is({ label: getLabel(definition) })}
				{#if shared.status === 'draft'}
					{m.it_goes_live_together_with_the_first()}
				{/if}
				{m.detach_it_to_give_this_page_a()}
				{#if Object.keys(definition.settings).length}
					{m.its_settings_are_only_for_this_page()}
				{/if}
			</p>
			<Link.Root href={sharedBlockPath(shared.id)}>{m.edit_shared_block()}</Link.Root>
		{/if}
	</div>
</FormPanel>
