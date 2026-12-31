<script lang="ts" generics="T extends object">
	import type { Snippet } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fade, type TransitionConfig } from 'svelte/transition';

	interface Props {
		/** Undefined while it loads. */
		value?: T;
		/** What to show once it is there. */
		children: Snippet<[T]>;
		/** What to show until then. It should be no higher, so that the page doesn't get shorter. */
		placeholder: Snippet;
	}

	/**
	 * Fades between a placeholder and what loads. The placeholder waits a moment, so that it doesn't
	 * flash when that is quick.
	 */
	let { value, children, placeholder }: Props = $props();

	const duration = $derived(prefersReducedMotion.current ? 0 : 200);

	/** Starts from how visible it is, as it may still be waiting or fading in. */
	const fadeOut = (node: Element) => (): TransitionConfig => {
		const from = Number(getComputedStyle(node).opacity);
		return { duration: from && duration, css: (t) => `opacity: ${t * from}` };
	};
</script>

<!-- Both are in the same cell, so that they can fade at the same time. -->
<div class="grid grid-cols-1">
	{#if value !== undefined}
		<div class="col-start-1 row-start-1" transition:fade={{ duration }}>
			{@render children(value)}
		</div>
	{:else}
		<!-- Not with `in:`, which would do nothing when the page opens. -->
		<div
			class="col-start-1 row-start-1 animate-in delay-200 duration-200 fade-in-0 fill-mode-backwards"
			out:fadeOut
		>
			{@render placeholder()}
		</div>
	{/if}
</div>
