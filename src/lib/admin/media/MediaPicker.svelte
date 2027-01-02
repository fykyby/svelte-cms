<script lang="ts">
	import { Dialog } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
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
			<Dialog.Title>
				{imagesOnly ? m.choose_an_image_title() : m.choose_a_file_title()}
			</Dialog.Title>
			<Dialog.Description>
				{canUpload ? m.upload_a_new_one_or_click_one() : m.click_one_from_the_library()}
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
		title={imagesOnly ? m.change_the_image() : m.change_the_file()}
		description={m.will_be_used_here_instead({ name: chosen.name })}
		action={imagesOnly ? m.change_image() : m.change_file()}
		onconfirm={() => chosen && use(chosen)}
		onclose={() => (chosen = undefined)}
	/>
{/if}
