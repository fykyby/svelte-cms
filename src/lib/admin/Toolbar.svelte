<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		/** Goes on the right, such as a search. On the left if there are no buttons. */
		children?: Snippet;
		/** Buttons for the whole page, on the left. */
		actions?: Snippet;
	}

	/** The row above the content of a page. What doesn't fit goes to the next line. */
	let { children, actions }: Props = $props();
</script>

<div class="flex flex-wrap items-center gap-3">
	{#if actions}
		<div class="flex flex-wrap gap-3">{@render actions()}</div>
	{/if}
	{#if children}
		<div class={['flex min-w-40 flex-1', actions && 'justify-end']}>{@render children()}</div>
	{/if}
</div>
