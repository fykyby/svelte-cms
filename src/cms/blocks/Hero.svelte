<script lang="ts">
	import { Hero } from '@fykyby/svelte-ui';
	import type { BlockProps } from '#lib/index.ts';
	import ActionButtons from '../components/ActionButtons.svelte';
	import type { hero } from './hero.ts';

	let { eyebrow, title, description, image, spacing, buttons }: BlockProps<typeof hero> = $props();
</script>

{#snippet actions()}
	<ActionButtons {buttons} />
{/snippet}

{#snippet media()}
	<img {...image} sizes="(min-width: 1280px) 1200px, 100vw" class="h-auto w-full rounded-card" />
{/snippet}

<Hero.Root
	eyebrow={eyebrow || undefined}
	{title}
	description={description || undefined}
	{spacing}
	media={image ? media : undefined}
	actions={buttons.length ? actions : undefined}
/>
