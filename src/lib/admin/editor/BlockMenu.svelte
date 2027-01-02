<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import { Button, DropdownMenu } from '@fykyby/svelte-ui';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import Share2Icon from '@lucide/svelte/icons/share-2';
	import SlidersIcon from '@lucide/svelte/icons/sliders-horizontal';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import UnlinkIcon from '@lucide/svelte/icons/unlink';

	interface Props {
		/** What the block is called here. */
		label: string;
		/** Left out if the block can't be shared, or already is. */
		onshare?: () => void;
		/** Left out if it isn't a shared block. */
		ondetach?: () => void;
		/** Left out if it has no settings. */
		onsettings?: () => void;
		/** Left out if the block is no longer in the config. */
		onduplicate?: () => void;
		onremove: () => void;
	}

	/** Does the same as the buttons above the form of a block, from the list of blocks. */
	let { label, onshare, ondetach, onsettings, onduplicate, onremove }: Props = $props();
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button.Root
				{...props}
				variant="ghost"
				size="icon"
				aria-label={m.actions_for({ path: label })}
			>
				<EllipsisIcon />
			</Button.Root>
		{/snippet}
	</DropdownMenu.Trigger>
	<!-- Over the form, where there is more room than over the sidebar. On phones, it moves to fit. -->
	<DropdownMenu.Content align="start" class="w-48">
		{#if onshare}
			<DropdownMenu.Item onSelect={onshare}><Share2Icon /> {m.share_block()}</DropdownMenu.Item>
		{/if}
		{#if ondetach}
			<DropdownMenu.Item onSelect={ondetach}><UnlinkIcon /> {m.detach()}</DropdownMenu.Item>
		{/if}
		{#if onsettings}
			<DropdownMenu.Item onSelect={onsettings}><SlidersIcon /> {m.settings()}</DropdownMenu.Item>
		{/if}
		{#if onduplicate}
			<DropdownMenu.Item onSelect={onduplicate}>
				<CopyIcon />
				{m.duplicate_label()}
			</DropdownMenu.Item>
		{/if}
		{#if onshare || ondetach || onsettings || onduplicate}<DropdownMenu.Separator />{/if}
		<DropdownMenu.Item variant="destructive" onSelect={onremove}>
			<TrashIcon />
			{m.remove()}
		</DropdownMenu.Item>
	</DropdownMenu.Content>
</DropdownMenu.Root>
