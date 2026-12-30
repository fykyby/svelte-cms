<script lang="ts">
	import { Posts } from '@fykyby/svelte-ui';
	import type { BlockProps } from '#lib/index.ts';
	import Anchor from '../components/Anchor.svelte';
	import { sectionProps } from '../section.ts';
	import type { readNext } from './read-next.ts';

	let { title, item, settings }: BlockProps<typeof readNext> = $props();
</script>

<Anchor name={settings.anchor} />
{#if item.next.length}
	<Posts.Root
		{...sectionProps(settings)}
		title={title || undefined}
		posts={item.next.map(({ title, excerpt, category, url, cover }) => ({
			title,
			href: url,
			description: excerpt || undefined,
			category: category?.name,
			image: cover && { ...cover, sizes: '(min-width: 1024px) 400px, 100vw' },
			imageAlt: cover?.alt
		}))}
	/>
{/if}
