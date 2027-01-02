<script lang="ts">
	import { Dialog } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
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
			<Dialog.Title>{m.upload_files_title()}</Dialog.Title>
			<Dialog.Description>{m.you_can_close_this_while_files_are()}</Dialog.Description>
		</Dialog.Header>
		<MediaUploader {queue} withAccess />
	</Dialog.Content>
</Dialog.Root>
