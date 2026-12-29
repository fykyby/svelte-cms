<script lang="ts">
	import { Dialog } from '@fykyby/svelte-ui';
	import MediaUploader from './MediaUploader.svelte';
	import type { UploadQueue } from './upload-queue.svelte.js';

	let { queue, onclose }: { queue: UploadQueue; onclose: () => void } = $props();
</script>

<Dialog.Root open onOpenChange={(open) => !open && onclose()}>
	<Dialog.Content class="sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>Upload files</Dialog.Title>
			<Dialog.Description>You can close this while files are uploading.</Dialog.Description>
		</Dialog.Header>
		<MediaUploader {queue} />
	</Dialog.Content>
</Dialog.Root>
