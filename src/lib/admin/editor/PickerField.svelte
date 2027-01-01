<script lang="ts">
	import { Collapsible, Field } from '@fykyby/svelte-ui';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { untrack, type Snippet } from 'svelte';
	import { FoldMotion } from './fold-motion.svelte.js';

	interface Props {
		label: string;
		/** Leaves out the text of the label. */
		hideLabel?: boolean;
		/** How many are chosen, if there can be several. They can then be folded. */
		count?: number;
		/** Whether what is chosen is unfolded. */
		open?: boolean;
		issues?: string[];
		/** `ghost` buttons to choose or remove the value. They stay above it. Left out if there are none. */
		buttons?: Snippet;
		/** What is chosen. Undefined while there is nothing. */
		value?: Snippet;
		/** More inputs, below the box. */
		below?: Snippet;
	}

	/** A field whose value is chosen somewhere else, like a file or an item. Looks like an input. */
	let {
		label,
		hideLabel = false,
		count,
		open = $bindable(true),
		issues,
		buttons,
		value,
		below
	}: Props = $props();

	const motion = new FoldMotion(untrack(() => open));
</script>

{#snippet name()}
	<span class="truncate">{label}</span>
	{#if count !== undefined}
		<span class="font-normal text-muted-foreground tabular-nums">{count}</span>
	{/if}
{/snippet}

{#snippet field()}
	{#if hideLabel}
		<!-- Something else already says what it is. -->
	{:else if count}
		<!-- As high as the label of a field without anything to fold, but easier to hit. -->
		<Collapsible.Trigger
			class="group relative flex max-w-full items-center gap-2 justify-self-start rounded-check text-subhead font-medium focus-ring after:absolute after:-inset-2"
		>
			<ChevronRightIcon
				class="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-glass group-data-[state=open]:rotate-90"
			/>
			{@render name()}
		</Collapsible.Trigger>
	{:else}
		<span class="flex items-center gap-2 text-subhead font-medium">{@render name()}</span>
	{/if}
	<!-- The whole box gets the error halo. The button in it has the `aria-invalid`, for the focus. Clipped,
	     as the line above what is chosen would stick out of the corners while it folds. -->
	<div class="overflow-clip rounded-field glass-thin has-[[aria-invalid=true]]:invalid-ring-shown">
		{#if buttons}
			<div
				class="flex flex-wrap gap-1 p-1 [&_[aria-invalid=true]:not(:focus-visible)]:outline-none"
			>
				{@render buttons()}
			</div>
		{/if}
		{#if value && count !== undefined}
			<Collapsible.Content class={motion.class}>
				<div class={[buttons && 'border-t']}>{@render value()}</div>
			</Collapsible.Content>
		{:else if value}
			<div class={[buttons && 'border-t']}>{@render value()}</div>
		{/if}
	</div>
	{@render below?.()}
	<Field.Error errors={issues} />
{/snippet}

{#if count === undefined}
	<Field.Root role="group" aria-label={label}>{@render field()}</Field.Root>
{:else}
	<Collapsible.Root bind:open onOpenChangeComplete={motion.complete}>
		<Field.Root role="group" aria-label={label}>{@render field()}</Field.Root>
	</Collapsible.Root>
{/if}
