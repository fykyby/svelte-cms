<script lang="ts">
	import { Dialog } from '@fykyby/svelte-ui';
	import type { MediaItem } from '../../core/media.js';
	import ConfirmDialog from '../ConfirmDialog.svelte';
	import MediaLibrary from './MediaLibrary.svelte';
	import MediaUploader from './MediaUploader.svelte';
	import UploadTasks from './UploadTasks.svelte';
	import { UploadQueue } from './upload-queue.svelte.js';

	interface Props {
		imagesOnly: boolean;
		/** The id of the file that is used now. Asks before another one takes its place. */
		current: string;
		onselect: (item: MediaItem) => void;
		onclose: () => void;
	}

	let { imagesOnly, current, onselect, onclose }: Props = $props();

	let open = $state(true);

	const queue = new UploadQueue();
	let page = $state(1);
	/** Waits for an answer. */
	let chosen = $state.raw<MediaItem>();

	function choose(item: MediaItem) {
		if (current && item.id !== current) chosen = item;
		else use(item);
	}

	function use(item: MediaItem) {
		open = false;
		onselect(item);
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-3xl">
		<Dialog.Header>
			<Dialog.Title>Choose {imagesOnly ? 'an image' : 'a file'}</Dialog.Title>
			<Dialog.Description>Upload a new one, or click one from the library.</Dialog.Description>
		</Dialog.Header>
		<MediaUploader {queue} {imagesOnly} />
		<MediaLibrary bind:page inDialog {imagesOnly} onselect={choose} />
		<UploadTasks {queue} onfinish={() => (page = 1)} />
	</Dialog.Content>
</Dialog.Root>

{#if chosen}
	<ConfirmDialog
		title="Change the {imagesOnly ? 'image' : 'file'}?"
		description="“{chosen.name}” will be used here instead once you save."
		action="Change {imagesOnly ? 'image' : 'file'}"
		onconfirm={() => chosen && use(chosen)}
		onclose={() => (chosen = undefined)}
	/>
{/if}
