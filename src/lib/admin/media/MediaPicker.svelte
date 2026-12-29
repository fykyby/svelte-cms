<script lang="ts">
	import { Dialog } from '@fykyby/svelte-ui';
	import type { MediaItem } from '../../core/media.js';
	import MediaLibrary from './MediaLibrary.svelte';
	import MediaUploader from './MediaUploader.svelte';
	import UploadTasks from './UploadTasks.svelte';
	import { UploadQueue } from './upload-queue.svelte.js';

	interface Props {
		imagesOnly: boolean;
		onselect: (item: MediaItem) => void;
		onclose: () => void;
	}

	let { imagesOnly, onselect, onclose }: Props = $props();

	const queue = new UploadQueue();
</script>

<Dialog.Root open onOpenChange={(open) => !open && onclose()}>
	<Dialog.Content class="sm:max-w-3xl">
		<Dialog.Header>
			<Dialog.Title>Choose {imagesOnly ? 'an image' : 'a file'}</Dialog.Title>
			<Dialog.Description>Upload a new one, or click one from the library.</Dialog.Description>
		</Dialog.Header>
		<div class="grid grid-cols-1 gap-6">
			<MediaUploader {queue} {imagesOnly} />
			<MediaLibrary {imagesOnly} {onselect} />
		</div>
		<UploadTasks {queue} />
	</Dialog.Content>
</Dialog.Root>
