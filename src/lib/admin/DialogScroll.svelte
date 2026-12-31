<script lang="ts">
	import { cn } from '@fykyby/svelte-ui';
	import type { Snippet } from 'svelte';
	import type { ClassValue } from 'svelte/elements';

	interface Props {
		/** What scrolls, such as to go back to the top. */
		ref?: HTMLElement;
		/** Without padding, for lists whose rows reach the edges of the dialog. */
		flush?: boolean;
		class?: ClassValue;
		children: Snippet;
	}

	/**
	 * The part of a dialog that can get long. Only this scrolls, between lines from one edge of the
	 * dialog to the other, so that the title above it and the buttons below it stay in view. What is
	 * around it has to be a column that can shrink (`flex flex-col`, `cms-tall:min-h-0`), with the gap
	 * of the dialog (`gap-(--card-padding)`).
	 */
	let { ref = $bindable(), flush = false, class: className, children }: Props = $props();
</script>

<!-- `relative` keeps hidden inputs from making the dialog longer. The padding isn't on the element that
     scrolls, as the toolbar of rich text would stay that far from the top. -->
<div
	bind:this={ref}
	class={cn(
		'relative -mx-(--card-padding) min-h-16 shrink-0 border-y',
		'cms-last:-mb-(--card-padding) cms-last:border-b-0',
		'cms-tall:shrink cms-tall:overflow-y-auto cms-tall:overscroll-contain',
		className
	)}
>
	{#if flush}
		{@render children()}
	{:else}
		<div class="grid grid-cols-1 gap-6 p-(--card-padding)">{@render children()}</div>
	{/if}
</div>
