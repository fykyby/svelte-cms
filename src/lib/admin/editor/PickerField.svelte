<script lang="ts">
	import { Field } from '@fykyby/svelte-ui';
	import type { Snippet } from 'svelte';

	interface Props {
		label: string;
		/** Leaves out the text of the label. */
		hideLabel?: boolean;
		/** How many are chosen, if there can be several. */
		count?: number;
		issues?: string[];
		/** `ghost` buttons to choose or remove the value. They stay above it. */
		buttons: Snippet;
		/** What is chosen. Undefined while there is nothing. */
		value?: Snippet;
		/** More inputs, below the box. */
		below?: Snippet;
	}

	/** A field whose value is chosen somewhere else, like a file or an item. Looks like an input. */
	let { label, hideLabel = false, count, issues, buttons, value, below }: Props = $props();
</script>

<Field.Root role="group" aria-label={label}>
	{#if !hideLabel}
		<span class="flex items-baseline gap-2 text-subhead font-medium">
			{label}
			{#if count !== undefined}
				<span class="font-normal text-muted-foreground tabular-nums">{count}</span>
			{/if}
		</span>
	{/if}
	<!-- The whole box gets the error halo. The button in it has the `aria-invalid`, for the focus. -->
	<div class="rounded-field glass-thin has-[[aria-invalid=true]]:invalid-ring-shown">
		<div class="flex flex-wrap gap-1 p-1 [&_[aria-invalid=true]:not(:focus-visible)]:outline-none">
			{@render buttons()}
		</div>
		{#if value}<div class="border-t">{@render value()}</div>{/if}
	</div>
	{@render below?.()}
	<Field.Error errors={issues} />
</Field.Root>
