<script lang="ts">
	import { Button, Spinner, toast, Tooltip } from '@fykyby/svelte-ui';
	import UploadIcon from '@lucide/svelte/icons/upload';
	import type { MediaItem } from '../../core/media.js';
	import AdminPage from '../AdminPage.svelte';
	import DeleteMediaDialog from './DeleteMediaDialog.svelte';
	import MediaActions from './MediaActions.svelte';
	import MediaDialog from './MediaDialog.svelte';
	import MediaLibrary from './MediaLibrary.svelte';
	import UploadDialog from './UploadDialog.svelte';
	import UploadTasks from './UploadTasks.svelte';
	import { UploadQueue } from './upload-queue.svelte.js';

	let dialog = $state.raw<{ type: 'upload' } | { type: 'edit' | 'delete'; item: MediaItem }>();
	const close = () => (dialog = undefined);
	let listPage = $state(1);

	function askToDelete() {
		if (dialog?.type === 'edit') dialog = { type: 'delete', item: dialog.item };
	}

	// Here and not in the dialog, so that closing it doesn't stop the uploads.
	const queue = new UploadQueue();

	function closeUpload() {
		queue.clearFailed();
		close();
	}

	function finishUpload() {
		toast.success('Upload finished');
		listPage = 1;
		if (dialog?.type === 'upload') close();
	}

	/** The dialog shows what went wrong, if it is open. */
	function reportFailure(file: File) {
		if (dialog?.type !== 'upload') toast.error(`${file.name} could not be uploaded`);
	}
</script>

{#snippet actions()}
	<Button.Root onclick={() => (dialog = { type: 'upload' })}>
		{#if queue.unfinished.length}
			<Spinner.Root label="" data-icon="inline-start" /> Uploading {queue.unfinished.length}
		{:else}
			<UploadIcon data-icon="inline-start" /> Upload files
		{/if}
	</Button.Root>
{/snippet}

<AdminPage title="Media" {actions}>
	<!-- Its own, so that apps don't need one for the admin. -->
	<Tooltip.Provider>
		<MediaLibrary
			bind:page={listPage}
			onselect={(item: MediaItem) => (dialog = { type: 'edit', item })}
		>
			{#snippet actions(item: MediaItem)}
				<MediaActions {item} ondelete={() => (dialog = { type: 'delete', item })} />
			{/snippet}
		</MediaLibrary>
	</Tooltip.Provider>
</AdminPage>

<UploadTasks {queue} onfinish={finishUpload} onfailure={reportFailure} />

{#if dialog?.type === 'upload'}
	<UploadDialog {queue} onclose={closeUpload} />
{:else if dialog?.type === 'edit'}
	<MediaDialog item={dialog.item} onclose={close} ondelete={askToDelete} />
{:else if dialog?.type === 'delete'}
	<DeleteMediaDialog item={dialog.item} onclose={close} />
{/if}
