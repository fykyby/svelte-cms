<script lang="ts">
	import { Button, Field } from '@fykyby/svelte-ui';
	import FileIcon from '@lucide/svelte/icons/file';
	import ImageIcon from '@lucide/svelte/icons/image';
	import type { MediaItem } from '../../core/media.js';
	import { getMedia } from '../../remote/admin-media.remote.js';
	import MediaPicker from '../media/MediaPicker.svelte';
	import MediaThumbnail from '../media/MediaThumbnail.svelte';

	interface Props {
		kind: 'image' | 'file';
		label: string;
		/** The file's id. Empty if none is chosen. */
		value: string;
		issues?: string[];
	}

	let { kind, label, value = $bindable(), issues }: Props = $props();

	const item = $derived(value ? await getMedia(value) : undefined);
	const Icon = $derived(kind === 'image' ? ImageIcon : FileIcon);
	let picking = $state(false);

	function select(chosen: MediaItem) {
		value = chosen.id;
		picking = false;
	}
</script>

<Field.Root role="group" aria-label={label}>
	<span class="text-subhead font-medium">{label}</span>
	<div class="flex items-center gap-4">
		{#if item}
			<MediaThumbnail {item} sizes="96px" class="size-24 shrink-0 rounded-card border" />
		{:else}
			<div
				class="flex size-24 shrink-0 items-center justify-center rounded-card border bg-fill text-muted-foreground"
			>
				<Icon class="size-6" />
			</div>
		{/if}
		<div class="grid min-w-0 grid-cols-1 gap-2">
			{#if item}
				<span class="truncate text-subhead">{item.name}</span>
			{:else if value}
				<span class="text-subhead text-muted-foreground">This {kind} was deleted.</span>
			{/if}
			<div class="flex flex-wrap gap-2">
				<Button.Root
					variant="outline"
					size="sm"
					aria-invalid={issues?.length ? 'true' : undefined}
					onclick={() => (picking = true)}
				>
					{value ? 'Change' : `Choose ${kind}`}
				</Button.Root>
				{#if value}
					<Button.Root variant="ghost" size="sm" onclick={() => (value = '')}>Remove</Button.Root>
				{/if}
			</div>
		</div>
	</div>
	<Field.Error errors={issues} />
</Field.Root>

{#if picking}
	<MediaPicker imagesOnly={kind === 'image'} onselect={select} onclose={() => (picking = false)} />
{/if}
