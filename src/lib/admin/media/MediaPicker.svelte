<script lang="ts">
	import { Dialog } from '@fykyby/svelte-ui';
	import { findCollection } from '../../core/config.js';
	import { DEFAULT_MEDIA_VIEW, type MediaItem } from '../../core/media.js';
	import { getEditedItem } from '../collections/edited-item.js';
	import { getConfig } from '../config-context.js';
	import { getAccess } from '../access.js';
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

	const config = getConfig();
	const access = getAccess();
	const canUpload = access.can('media.edit');
	const edited = getEditedItem();
	/** Only the items of private collections can have private files. */
	const isPrivate = !!(edited && findCollection(config, edited.collection)?.private);

	const queue = new UploadQueue(
		isPrivate && access.can('private-media.view') ? 'private' : 'public'
	);
	let page = $state(1);
	let view = $state.raw(DEFAULT_MEDIA_VIEW);
	/** Waits for an answer. */
	let chosen = $state.raw<MediaItem>();

	function choose(item: MediaItem) {
		if (current && item.id !== current) chosen = item;
		else use(item);
	}

	/** So that the new files are on the screen. */
	function showNew() {
		page = 1;
		view = DEFAULT_MEDIA_VIEW;
	}

	function use(item: MediaItem) {
		open = false;
		onselect(item);
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-3xl">
		<Dialog.Header>
			<Dialog.Title>Choose {imagesOnly ? 'an Image' : 'a File'}</Dialog.Title>
			<Dialog.Description>
				{canUpload
					? 'Upload a new one, or click one from the library.'
					: 'Click one from the library.'}
			</Dialog.Description>
		</Dialog.Header>
		{#if canUpload}<MediaUploader {queue} {imagesOnly} withAccess={isPrivate} />{/if}
		<MediaLibrary
			bind:page
			bind:view
			inDialog
			{imagesOnly}
			usableOnly={!isPrivate}
			onselect={choose}
		/>
		<UploadTasks {queue} onfinish={showNew} />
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
