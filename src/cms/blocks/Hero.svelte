<script lang="ts">
	import { Hero } from '@fykyby/svelte-ui';
	import type { BlockProps } from '#lib/index.ts';
	import ActionButtons from '../components/ActionButtons.svelte';
	import Anchor from '../components/Anchor.svelte';
	import { sectionProps } from '../section.ts';
	import type { hero } from './hero.ts';

	let { eyebrow, title, description, image, buttons, settings }: BlockProps<typeof hero> = $props();

	const sizes = $derived.by(() => {
		if (settings.layout === 'split') return '(min-width: 1024px) 50vw, 100vw';
		return settings.width === 'full' ? '100vw' : '(min-width: 1280px) 1200px, 100vw';
	});
</script>

{#snippet actions()}
	<ActionButtons {buttons} />
{/snippet}

{#snippet media()}
	<img {...image} {sizes} class="h-auto w-full rounded-card" />
{/snippet}

<Anchor name={settings.anchor} />
<Hero.Root
	eyebrow={eyebrow || undefined}
	{title}
	description={description || undefined}
	{...sectionProps(settings)}
	variant={settings.layout === 'split' ? 'split' : 'default'}
	media={image ? media : undefined}
	actions={buttons.some(({ href }) => href) ? actions : undefined}
/>
