<script lang="ts">
	import { cn } from '@fykyby/svelte-ui';
	import FileIcon from '@lucide/svelte/icons/file';
	import { getExtension, type MediaItem } from '../../core/media.js';

	interface Props {
		item: MediaItem;
		/** How wide it is shown, for the browser to choose a file. */
		sizes: string;
		class?: string;
	}

	let { item, sizes, class: className }: Props = $props();

	const shape = 'aspect-square bg-fill';
</script>

<!-- The name is always next to it, so it has no text of its own. -->
{#if item.image}
	<img
		src={item.image.src}
		srcset={item.image.srcset}
		{sizes}
		alt=""
		loading="lazy"
		class={cn(shape, 'object-cover', className)}
	/>
{:else}
	<div
		aria-hidden="true"
		class={cn(
			shape,
			'flex flex-col items-center justify-center gap-2 overflow-hidden text-muted-foreground',
			className
		)}
	>
		<FileIcon class="size-6 shrink-0" />
		<span class="max-w-full truncate px-2 text-footnote uppercase">{getExtension(item)}</span>
	</div>
{/if}
