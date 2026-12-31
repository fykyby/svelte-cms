<script lang="ts">
	import type { TextFinding } from '../../core/text/findings.js';

	interface Props {
		title: string;
		findings: TextFinding[];
		/** What it says if there are none. */
		none: string;
		/** The passage that is marked on the page. */
		chosen?: string;
		onchoose: (passage: string) => void;
	}

	let { title, findings, none, chosen, onchoose }: Props = $props();
</script>

<section class="grid grid-cols-1 gap-3">
	<h3 class="text-headline">{title}</h3>
	{#if findings.length}
		<ul class="grid grid-cols-1 gap-4">
			{#each findings as { text, excerpts } (text)}
				<li class="grid grid-cols-1 gap-2">
					<p class="break-words">{text}</p>
					{#each excerpts as excerpt (excerpt)}
						<button
							type="button"
							class="rounded-item border px-3 py-2 text-left text-footnote focus-ring transition-colors ease-glass hover:tint aria-pressed:bg-accent"
							aria-pressed={excerpt === chosen}
							onclick={() => onchoose(excerpt)}
						>
							<span class="line-clamp-2 break-words">{excerpt}</span>
						</button>
					{/each}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-muted-foreground">{none}</p>
	{/if}
</section>
