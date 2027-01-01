<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		/** Goes on the right, such as a search. On the left if there are no buttons. */
		children?: Snippet;
		/** Buttons for the whole page, on the left. */
		actions?: Snippet;
		/** Stays below the header while the page scrolls. For pages that `fill` the window. */
		docked?: boolean;
	}

	/** The row above the content of a page. What doesn't fit goes to the next line. */
	let { children, actions, docked = false }: Props = $props();
</script>

<div
	class={[
		'flex flex-wrap items-center gap-3',
		docked && [
			'sticky top-16 z-20 -mx-6 -mt-6 border-b border-glass-edge glass px-6 py-2 glass-docked',
			'cms-fill:static cms-fill:m-0 cms-fill:border-0 cms-fill:bg-transparent cms-fill:p-0 cms-fill:shadow-none'
		]
	]}
>
	{#if actions}
		<div class={['flex flex-wrap items-center gap-3', docked && 'max-sm:gap-1']}>
			{@render actions()}
		</div>
	{/if}
	{#if children}
		<div class={['flex min-w-40 flex-1', actions && 'justify-end']}>{@render children()}</div>
	{/if}
</div>
