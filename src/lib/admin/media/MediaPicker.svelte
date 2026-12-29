<script lang="ts">
	import { Dialog } from '@fykyby/svelte-ui';
	import type { MediaItem } from '../../core/media.js';
	import MediaLibrary from './MediaLibrary.svelte';

	interface Props {
		imagesOnly: boolean;
		onselect: (item: MediaItem) => void;
		onclose: () => void;
	}

	let { imagesOnly, onselect, onclose }: Props = $props();
</script>

<Dialog.Root open onOpenChange={(open) => !open && onclose()}>
	<Dialog.Content class="sm:max-w-3xl">
		<Dialog.Header>
			<Dialog.Title>Choose {imagesOnly ? 'an image' : 'a file'}</Dialog.Title>
			<Dialog.Description>Upload a new one, or click one from the library.</Dialog.Description>
		</Dialog.Header>
		<MediaLibrary {imagesOnly} {onselect} />
	</Dialog.Content>
</Dialog.Root>
