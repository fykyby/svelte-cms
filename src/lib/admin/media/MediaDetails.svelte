<script lang="ts">
	import { Badge } from '@fykyby/svelte-ui';
	import { formatBytes, getExtension, type MediaItem } from '../../core/media.js';

	interface Props {
		item: MediaItem;
		/** Says that the size of an image is that of all its widths together. */
		explain?: boolean;
	}

	/** The format, size and resolution of a file. */
	let { item, explain = false }: Props = $props();

	const details = $derived([
		item.image ? 'WebP' : getExtension(item).toUpperCase(),
		formatBytes(item.size) + (item.image && explain ? ' for all sizes' : ''),
		item.image && `${item.image.width} × ${item.image.height}`,
		item.private && 'Private'
	]);
</script>

<span class="flex flex-wrap gap-1">
	{#each details.filter(Boolean) as detail (detail)}
		<Badge.Root variant="secondary" class="px-2">{detail}</Badge.Root>
	{/each}
</span>
