<script lang="ts">
	import { Card } from '@fykyby/svelte-ui';
	import type { Snippet } from 'svelte';

	interface Props {
		/** Names the panel. */
		label: string;
		/** Stays in view while the rest scrolls. */
		header?: Snippet;
		children: Snippet;
	}

	/** What is edited, next to the list of blocks or on its own. It scrolls if it is too long. */
	let { label, header, children }: Props = $props();
</script>

<section aria-label={label} class="flex min-h-0 flex-col">
	<!-- Clipped instead of hidden, so that the toolbar of rich text can stay in view when the page
	     scrolls instead. -->
	<Card.Root class="min-h-0 gap-0 overflow-clip py-0">
		{#if header}
			<div
				class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b px-(--card-padding) py-4"
			>
				{@render header()}
			</div>
		{/if}
		<!-- `relative` keeps hidden inputs from making the page longer. The padding isn't on the element
		     that scrolls, as the toolbar of rich text would stay that far from the top. -->
		<div class="relative min-h-0 cms-fill:overflow-y-auto cms-fill:overscroll-contain">
			<div class="p-(--card-padding)">{@render children()}</div>
		</div>
	</Card.Root>
</section>
