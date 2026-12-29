<script lang="ts">
	import { Button, Cta } from '@fykyby/svelte-ui';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import type { BlockProps } from '#lib/index.ts';
	import ActionButtons from '../components/ActionButtons.svelte';
	import type { cta } from './cta.ts';

	let { title, description, style, buttons, download }: BlockProps<typeof cta> = $props();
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

<Cta.Root
	card={style === 'card'}
	{title}
	description={description || undefined}
	actions={buttons.length || download ? actions : undefined}
/>
