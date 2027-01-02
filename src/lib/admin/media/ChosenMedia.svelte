<script lang="ts">
	import type { MediaItem } from '../../core/media.js';
	import MediaDetails from './MediaDetails.svelte';
	import MediaThumbnail from './MediaThumbnail.svelte';
	import MissingMedia from './MissingMedia.svelte';

	interface Props {
		id: string;
		/** Missing if it was deleted, or the role doesn't let someone see it. */
		item: MediaItem | null | undefined;
		kind: 'image' | 'file';
	}

	/** The file that a field has, in its box. */
	let { id, item, kind }: Props = $props();
</script>

{#if item}
	<div class="flex min-w-0 items-center gap-4 p-4">
		<MediaThumbnail {item} sizes="64px" class="size-16 shrink-0 rounded-item" />
		<div class="grid min-w-0 grid-cols-1 gap-2">
			<span class="truncate text-subhead">{item.name}</span>
			<MediaDetails {item} />
		</div>
	</div>
{:else}
	<p class="p-4 text-subhead text-muted-foreground"><MissingMedia {id} {kind} /></p>
{/if}
