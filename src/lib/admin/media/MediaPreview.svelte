<script lang="ts">
	import { Button, Dialog } from '@fykyby/svelte-ui';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import { m } from '../../paraglide/messages.js';
	import { getLargestUrl, type CmsImage, type MediaItem } from '../../core/media.js';
	import MediaDetails from './MediaDetails.svelte';

	interface Props {
		item: MediaItem;
		image: CmsImage;
		onclose: () => void;
	}

	/** Shows a whole image, as large as the window allows. Also opens on top of other dialogs. */
	let { item, image, onclose }: Props = $props();

	let open = $state(true);
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex h-full flex-col sm:max-w-[calc(100%-2rem)]">
		<Dialog.Header>
			<Dialog.Title class="truncate">{item.name}</Dialog.Title>
			<Dialog.Description><MediaDetails {item} /></Dialog.Description>
		</Dialog.Header>
		<!-- Small images aren't enlarged. -->
		<img
			src={image.src}
			srcset={image.srcset}
			sizes="min(100vw, {image.width}px)"
			alt={image.alt || item.name}
			class="min-h-0 w-full flex-1 object-scale-down"
		/>
		<Dialog.Footer>
			<Button.Root variant="outline" href={getLargestUrl(image)} target="_blank" rel="noopener">
				<ExternalLinkIcon data-icon="inline-start" />
				{m.open_in_new_tab()}
			</Button.Root>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
