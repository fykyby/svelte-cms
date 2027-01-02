<script lang="ts">
	import { Badge } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { formatBytes, getExtension, MEDIA_ACCESS, type MediaItem } from '../../core/media.js';

	interface Props {
		item: MediaItem;
		/** Says that the size of an image is that of all its widths together. */
		explain?: boolean;
	}

	/** The format, size and resolution of a file, and who can open it unless everyone can. */
	let { item, explain = false }: Props = $props();

	const details = $derived([
		item.image ? m.webp() : getExtension(item).toUpperCase(),
		item.image && explain
			? m.for_all_sizes({ size: formatBytes(item.size) })
			: formatBytes(item.size),
		item.image && `${item.image.width} × ${item.image.height}`
	]);
</script>

<span class="flex flex-wrap gap-1">
	{#each details.filter(Boolean) as detail (detail)}
		<Badge.Root variant="secondary" class="px-2">{detail}</Badge.Root>
	{/each}
	{#if item.access !== 'public'}
		<Badge.Root class="px-2">{MEDIA_ACCESS[item.access]()}</Badge.Root>
	{/if}
</span>
