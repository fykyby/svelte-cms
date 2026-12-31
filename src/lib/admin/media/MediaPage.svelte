<script lang="ts">
	import { Button, Spinner, toast, Tooltip } from '@fykyby/svelte-ui';
	import UploadIcon from '@lucide/svelte/icons/upload';
	import { DEFAULT_MEDIA_VIEW, type MediaItem } from '../../core/media.js';
	import AdminPage from '../AdminPage.svelte';
	import AltsDialog from './AltsDialog.svelte';
	import DeleteMediaDialog from './DeleteMediaDialog.svelte';
	import MediaActions from './MediaActions.svelte';
	import MediaDialog from './MediaDialog.svelte';
	import MediaLibrary from './MediaLibrary.svelte';
	import UploadDialog from './UploadDialog.svelte';
	import UploadTasks from './UploadTasks.svelte';
	import { UploadQueue } from './upload-queue.svelte.js';

	let dialog = $state.raw<{ type: 'edit' | 'delete'; item: MediaItem }>();
	const close = () => (dialog = undefined);
	let uploading = $state(false);
	let addingAlts = $state(false);
	let listPage = $state(1);
	let view = $state.raw(DEFAULT_MEDIA_VIEW);

	function askToDelete() {
		if (dialog?.type === 'edit') dialog = { type: 'delete', item: dialog.item };
	}

	// Here and not in the dialog, so that closing it doesn't stop the uploads.
	const queue = new UploadQueue();

	function finishUpload() {
		toast.success('Upload finished');
		// So that the new files are on the screen.
		listPage = 1;
		view = DEFAULT_MEDIA_VIEW;
		uploading = false;
	}

	/** The dialog shows what went wrong, if it is open. */
	function reportFailure(file: File) {
		if (!uploading) toast.error(`${file.name} could not be uploaded`);
	}
</script>

{#snippet toolbar()}
	<Button.Root onclick={() => (uploading = true)}>
		{#if queue.unfinished.length}
			<Spinner.Root label="" data-icon="inline-start" /> Uploading {queue.unfinished.length}
		{:else}
			<UploadIcon data-icon="inline-start" /> Upload files
		{/if}
	</Button.Root>
	<Button.Root variant="outline" onclick={() => (addingAlts = true)}>Add alt texts</Button.Root>
{/snippet}

<AdminPage title="Media" fill>
	<!-- Its own, so that apps don't need one for the admin. -->
	<Tooltip.Provider>
		<MediaLibrary
			bind:page={listPage}
			bind:view
			{toolbar}
			onselect={(item: MediaItem) => (dialog = { type: 'edit', item })}
		>
			{#snippet actions(item: MediaItem)}
				<MediaActions {item} ondelete={() => (dialog = { type: 'delete', item })} />
			{/snippet}
		</MediaLibrary>
	</Tooltip.Provider>
</AdminPage>

<UploadTasks {queue} onfinish={finishUpload} onfailure={reportFailure} />

<UploadDialog {queue} bind:open={uploading} onclose={() => queue.clearFailed()} />
{#if addingAlts}<AltsDialog onclose={() => (addingAlts = false)} />{/if}
{#if dialog?.type === 'edit'}
	<MediaDialog item={dialog.item} onclose={close} ondelete={askToDelete} />
{:else if dialog?.type === 'delete'}
	<DeleteMediaDialog item={dialog.item} onclose={close} />
{/if}
