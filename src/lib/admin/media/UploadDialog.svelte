<script lang="ts">
	import { Dialog } from '@fykyby/svelte-ui';
	import MediaUploader from './MediaUploader.svelte';
	import type { UploadQueue } from './upload-queue.svelte.js';

	interface Props {
		queue: UploadQueue;
		open: boolean;
		onclose: () => void;
	}

	let { queue, open = $bindable(), onclose }: Props = $props();
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>Upload Files</Dialog.Title>
			<Dialog.Description>You can close this while files are uploading.</Dialog.Description>
		</Dialog.Header>
		<MediaUploader {queue} withAccess />
	</Dialog.Content>
</Dialog.Root>
