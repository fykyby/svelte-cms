<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import type { Snippet } from 'svelte';
	import { INTENTS, type FocusTarget, type SearchFocus } from '../../core/search-focus.js';
	import FocusDialog from './FocusDialog.svelte';

	interface Props {
		target: FocusTarget;
		focus: SearchFocus;
		/** More about them, such as where the main phrase is. */
		children?: Snippet;
	}

	/** What a page or an item should be found for, with a button to change it. */
	let { target, focus, children }: Props = $props();

	let editing = $state(false);
</script>

<section class="grid grid-cols-1 gap-3">
	<div class="flex items-center justify-between gap-3">
		<h3 class="text-headline">Search Phrases</h3>
		<Button.Root variant="outline" size="sm" onclick={() => (editing = true)}>
			{focus.phrase ? 'Change' : 'Add'}
		</Button.Root>
	</div>
	{#if focus.phrase}
		<p class="font-medium break-words">{focus.phrase}</p>
	{:else}
		<p class="text-muted-foreground">Say what people should find this {target.kind} for.</p>
	{/if}
	{#if focus.more.length}
		<p class="text-footnote break-words text-muted-foreground">Also {focus.more.join(', ')}</p>
	{/if}
	{#if focus.intent}
		<p class="text-footnote text-muted-foreground">People want to: {INTENTS[focus.intent]}</p>
	{/if}
	{@render children?.()}
</section>

{#if editing}
	<FocusDialog {target} current={focus} onclose={() => (editing = false)} />
{/if}
