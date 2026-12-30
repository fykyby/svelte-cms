<script lang="ts">
	import { Button, Cta } from '@fykyby/svelte-ui';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import type { BlockProps } from '#lib/index.ts';
	import ActionButtons from '../components/ActionButtons.svelte';
	import Anchor from '../components/Anchor.svelte';
	import { sectionProps } from '../section.ts';
	import type { cta } from './cta.ts';

	let { title, description, buttons, download, image, settings }: BlockProps<typeof cta> = $props();
</script>

{#snippet actions()}
	<ActionButtons {buttons} />
	{#if download}
		<Button.Root size="lg" variant="outline" href={download.url} download>
			<DownloadIcon data-icon="inline-start" />
			{download.name}
		</Button.Root>
	{/if}
{/snippet}

{#snippet media()}
	<img {...image} sizes="(min-width: 1024px) 50vw, 100vw" class="h-auto w-full rounded-card" />
{/snippet}

<Anchor name={settings.anchor} />
<Cta.Root
	card={settings.style === 'card'}
	{...sectionProps(settings)}
	variant={settings.layout === 'split' ? 'split' : 'default'}
	{title}
	description={description || undefined}
	actions={buttons.some(({ href }) => href) || download ? actions : undefined}
	media={image ? media : undefined}
/>
