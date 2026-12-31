<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import { getMedia } from '../../remote/admin-media.remote.js';
	import MediaDetails from '../media/MediaDetails.svelte';
	import MediaThumbnail from '../media/MediaThumbnail.svelte';

	let { id, kind }: { id: string; kind: 'image' | 'file' } = $props();

	const item = $derived(await getMedia(id));
</script>

{#if item}
	<div class="flex flex-wrap items-center gap-4">
		<MediaThumbnail {item} sizes="64px" class="size-16 shrink-0 rounded-item" />
		<div class="grid min-w-0 flex-1 grid-cols-1 gap-2">
			<span class="truncate">{item.name}</span>
			<MediaDetails {item} />
		</div>
		{#if kind === 'file'}
			<Button.Root variant="outline" size="sm" href={item.url} download="">
				<DownloadIcon data-icon="inline-start" /> Download
			</Button.Root>
		{/if}
	</div>
{:else}
	<span class="text-muted-foreground">This {kind} was deleted.</span>
{/if}
