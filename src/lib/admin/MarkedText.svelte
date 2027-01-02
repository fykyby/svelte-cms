<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		/** A message with its special parts between backticks, as Markdown has for code. */
		text: string;
		/** Shows one of them. Its number lets a message have several links. */
		children: Snippet<[part: string, number: number]>;
	}

	/** Shows a message with code, links or bold parts in it, wherever a language puts them. */
	let { text, children }: Props = $props();
</script>

{#each text.split('`') as part, index (index)}{#if index % 2}{@render children(
			part,
			(index - 1) / 2
		)}{:else}{part}{/if}{/each}
