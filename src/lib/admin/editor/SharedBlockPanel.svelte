<script lang="ts">
	import { Button, Card, Heading, Link } from '@fykyby/svelte-ui';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import UnlinkIcon from '@lucide/svelte/icons/unlink';
	import type { BlockDefinition } from '../../core/definitions.js';
	import { sharedBlockPath } from '../../core/paths.js';
	import type { SharedBlockInfo } from '../../core/shared-blocks.js';
	import StatusBadge from '../StatusBadge.svelte';

	interface Props {
		/** Undefined if it was deleted. */
		shared: SharedBlockInfo | undefined;
		/** Undefined if the block is no longer in the config. */
		definition: BlockDefinition | undefined;
		/** While the content for the copy is loading. */
		detaching: boolean;
		ondetach: () => void;
		onremove: (label: string) => void;
	}

	/** Takes the place of the form for a shared block, which has its own editor. */
	let { shared, definition, detaching, ondetach, onremove }: Props = $props();

	const label = $derived(shared?.name ?? 'Deleted shared block');
</script>

<section aria-label={label}>
	<Card.Root>
		<div class="flex flex-wrap items-center justify-between gap-3 px-(--card-padding)">
			<Heading.Root level={2} class="min-w-0 truncate text-headline">{label}</Heading.Root>
			<div class="flex flex-wrap gap-3">
				{#if shared && definition}
					<Button.Root
						variant="outline"
						size="sm"
						aria-label="Detach {label}"
						loading={detaching}
						onclick={ondetach}
					>
						<UnlinkIcon data-icon="inline-start" /> Detach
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
		<div class="grid justify-items-start gap-4 px-(--card-padding)">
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
				</p>
				<Link.Root href={sharedBlockPath(shared.id)}>Edit shared block</Link.Root>
			{/if}
		</div>
	</Card.Root>
</section>
