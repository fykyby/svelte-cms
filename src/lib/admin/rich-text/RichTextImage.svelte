<script lang="ts">
	import { Button, Input } from '@fykyby/svelte-ui';
	import CaptionsIcon from '@lucide/svelte/icons/captions';
	import ImageIcon from '@lucide/svelte/icons/image';
	import ImagePlusIcon from '@lucide/svelte/icons/image-plus';
	import ReplaceIcon from '@lucide/svelte/icons/replace';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { m } from '../../paraglide/messages.js';
	import type { CmsImage } from '../../core/media.js';
	import { flushSync, type Component } from 'svelte';
	import { MAX_ROW_IMAGES } from '../../core/rich-text.js';
	import { getMedia } from '../../remote/admin-media.remote.js';
	import MissingMedia from '../media/MissingMedia.svelte';

	interface Props {
		/** The id of the image. */
		id: string;
		caption: string;
		/** Whether the text cursor is on it, so that Backspace removes it. */
		selected: boolean;
		/** How many images are next to each other here, with this one. */
		countRow: () => number;
		oncaption: (caption: string) => void;
		onbeside: () => void;
		onreplace: () => void;
		onremove: () => void;
	}

	let { id, caption, selected, countRow, oncaption, onbeside, onreplace, onremove }: Props =
		$props();

	/** How wide it is at most, from the height of its area. That is lower in a row. */
	function describeWidth({ width, height }: CmsImage): string {
		const [areaHeight, areaWidth] = countRow() > 1 ? [136, 300] : [232, 600];
		return `${Math.ceil(Math.min((areaHeight * width) / height, areaWidth))}px`;
	}

	/** Most images have no caption, so its input only shows once someone wants one. */
	let writing = $state(false);
	let input = $state<HTMLInputElement | null>(null);

	function addCaption() {
		writing = true;
		// Right away, so that nothing typed is lost.
		flushSync();
		input?.focus();
	}
</script>

<!-- Without a text, it says why there is no image. -->
{#snippet placeholder(text?: string)}
	<div class="flex flex-col items-center gap-2 p-4 text-center text-subhead text-muted-foreground">
		<ImageIcon class="size-6" />
		{#if text}{text}{:else}<span><MissingMedia {id} kind="image" /></span>{/if}
	</div>
{/snippet}

{#snippet action(label: string, Icon: Component, onclick: () => void)}
	<Button.Root variant="ghost" size="icon-sm" aria-label={label} title={label} {onclick}>
		<Icon />
	</Button.Root>
{/snippet}

<figure
	class={[
		'flex h-full flex-col overflow-clip rounded-card border border-input bg-popover shadow-sm select-none',
		// Outside the editor, its selection stays, but doesn't matter.
		selected && 'in-[.ProseMirror:focus]:focus-ring-shown'
	]}
>
	<div data-image-area class="flex h-64 cursor-grab items-center justify-center bg-fill-strong p-3">
		<svelte:boundary>
			{const item = $derived(await getMedia(id))}
			{#if item?.image}
				<img
					{...item.image}
					sizes={describeWidth(item.image)}
					draggable="false"
					class="h-auto max-h-full w-auto max-w-full rounded-item"
				/>
			{:else}
				{@render placeholder()}
			{/if}
			{#snippet pending()}{@render placeholder(m.loading())}{/snippet}
			{#snippet failed()}{@render placeholder(m.this_image_could_not_be_loaded())}{/snippet}
		</svelte:boundary>
	</div>
	<div data-image-controls class="grid grid-cols-1 gap-2 border-t p-2">
		{#if caption || writing}
			<Input.Root
				bind:ref={input}
				aria-label={m.caption()}
				placeholder={m.caption()}
				value={caption}
				oninput={(event) => oncaption(event.currentTarget.value)}
				onblur={() => (writing = false)}
			/>
		{/if}
		<div class="flex flex-wrap justify-center gap-1">
			{#if !caption && !writing}{@render action(m.add_caption(), CaptionsIcon, addCaption)}{/if}
			{#if countRow() < MAX_ROW_IMAGES}{@render action(
					m.add_image_beside(),
					ImagePlusIcon,
					onbeside
				)}{/if}
			{@render action(m.change_image(), ReplaceIcon, onreplace)}
			{@render action(m.remove_image(), TrashIcon, onremove)}
		</div>
	</div>
</figure>
