<script lang="ts">
	import { Hero } from '@fykyby/svelte-ui';
	import type { BlockProps } from '#lib/index.ts';
	import ActionButtons from '../components/ActionButtons.svelte';
	import type { hero } from './hero.ts';

	let { eyebrow, title, description, spacing, buttons }: BlockProps<typeof hero> = $props();
</script>

{#snippet actions()}
	<ActionButtons {buttons} />
{/snippet}

<Hero.Root
	eyebrow={eyebrow || undefined}
	{title}
	description={description || undefined}
	{spacing}
	actions={buttons.length ? actions : undefined}
/>
