<script lang="ts">
	import { Article } from '@fykyby/svelte-ui';
	import { RichText, type BlockProps } from '#lib/index.ts';
	import Anchor from '../components/Anchor.svelte';
	import { sectionProps } from '../section.ts';
	import type { article } from './article.ts';

	let { title, body, image, settings }: BlockProps<typeof article> = $props();

	const VARIANTS = { column: 'default', split: 'split', twoColumns: 'columns' } as const;
</script>

{#snippet media()}
	<img
		{...image}
		sizes="(min-width: 1280px) {settings.layout === 'twoColumns' ? 1200 : 688}px, 100vw"
		class="h-auto w-full rounded-card"
	/>
{/snippet}

<Anchor name={settings.anchor} />
<Article.Root
	{...sectionProps(settings)}
	variant={VARIANTS[settings.layout]}
	reverse={settings.imageSide === 'left'}
	title={title || undefined}
	media={image ? media : undefined}
>
	<RichText value={body} width={688} />
</Article.Root>
