<script lang="ts">
	import { Button, Spinner, toast, ToggleGroup, Tooltip } from '@fykyby/svelte-ui';
	import LockIcon from '@lucide/svelte/icons/lock';
	import UploadIcon from '@lucide/svelte/icons/upload';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
	import { DEFAULT_MEDIA_VIEW, type MediaItem } from '../../core/media.js';
	import { MEDIA_PATH, UPLOADS_PATH } from '../../core/paths.js';
	import { getUploadOptions } from '../../remote/admin-media.remote.js';
	import { hasUploads } from '../../remote/admin-uploads.remote.js';
	import { getAccess } from '../access.js';
	import AdminPage from '../AdminPage.svelte';
	import type { AccessAction } from '../bulk/bulk-action.js';
	import BulkActions from '../bulk/BulkActions.svelte';
	import type { Selection } from '../bulk/selection.svelte.js';
	import ToolbarButton from '../ToolbarButton.svelte';
	import AltsDialog from './AltsDialog.svelte';
	import BulkMediaDialog from './BulkMediaDialog.svelte';
	import DeleteMediaDialog from './DeleteMediaDialog.svelte';
	import MediaActions from './MediaActions.svelte';
	import MediaDialog from './MediaDialog.svelte';
	import MediaLibrary from './MediaLibrary.svelte';
	import UploadDialog from './UploadDialog.svelte';
	import UploadTasks from './UploadTasks.svelte';
	import { UploadQueue } from './upload-queue.svelte.js';
	import VisitorUploads from './VisitorUploads.svelte';

	const access = getAccess();
	const canEdit = $derived(access.can('media.edit'));
	const canPublish = $derived(access.can('media.publish'));
	const { hasVisitors } = $derived(await getUploadOptions());
	const canDelete = $derived(access.can('media.delete'));

	/** Images can only be public or private, so without the second there is nothing to choose. */
	const canHide = (items: MediaItem[]) =>
		access.can('private-media.view') || (hasVisitors && items.some(({ image }) => !image));

	const showsUploads = $derived(page.url.pathname === UPLOADS_PATH);
	/** For the switch, which shouldn't wait until the other section has loaded. */
	const chosen = $derived($state.eager(page.url.pathname) === UPLOADS_PATH ? 'uploads' : 'library');
	const hasSections = $derived(showsUploads || (await hasUploads()));

	function show(section: string) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(section === 'uploads' ? UPLOADS_PATH : MEDIA_PATH);
	}

	let dialog = $state.raw<
		| { type: 'edit' | 'delete'; item: MediaItem }
		| {
				type: 'bulk';
				action: 'delete' | AccessAction;
				items: MediaItem[];
				selection: Selection<MediaItem>;
		  }
	>();
	const close = () => (dialog = undefined);
	let uploading = $state(false);
	let addingAlts = $state(false);
	let listPage = $state(1);
	let view = $state.raw(DEFAULT_MEDIA_VIEW);

	function askToDelete() {
		if (dialog?.type === 'edit') dialog = { type: 'delete', item: dialog.item };
	}

	// Here and not in the dialog, so that neither closing it nor the other section stops the uploads.
	const queue = new UploadQueue();

	function finishUpload() {
		toast.success(m.upload_finished());
		// So that the new files are on the screen.
		listPage = 1;
		view = DEFAULT_MEDIA_VIEW;
		uploading = false;
	}

	/** The dialog shows what went wrong, if it is open. */
	function reportFailure(file: File) {
		if (!uploading) toast.error(m.could_not_be_uploaded({ name: file.name }));
	}
</script>

{#snippet toolbar()}
	{#if canEdit}
		<Button.Root onclick={() => (uploading = true)}>
			{#if queue.unfinished.length}
				<Spinner.Root label="" data-icon="inline-start" />
				{m.uploading({ count: queue.unfinished.length })}
			{:else}
				<UploadIcon data-icon="inline-start" /> {m.upload_files()}
			{/if}
		</Button.Root>
		<Button.Root variant="outline" onclick={() => (addingAlts = true)}>
			{m.add_alt_texts()}
		</Button.Root>
	{/if}
{/snippet}

{#snippet bulkActions(selection: Selection<MediaItem>)}
	<BulkActions
		{selection}
		ondelete={canDelete
			? (items: MediaItem[]) => (dialog = { type: 'bulk', action: 'delete', items, selection })
			: undefined}
	>
		{#if canPublish && canHide(selection.rows)}
			<ToolbarButton
				label={m.change_access()}
				Icon={LockIcon}
				onclick={() =>
					(dialog = { type: 'bulk', action: 'access', items: selection.rows, selection })}
			/>
		{/if}
	</BulkActions>
{/snippet}

{#snippet sections()}
	<ToggleGroup.Root type="single" required aria-label={m.section()} bind:value={() => chosen, show}>
		<ToggleGroup.Item value="library">{m.library()}</ToggleGroup.Item>
		<ToggleGroup.Item value="uploads">{m.uploads()}</ToggleGroup.Item>
	</ToggleGroup.Root>
{/snippet}

<AdminPage title={m.media()} status={hasSections ? sections : undefined} fill>
	{#if showsUploads}
		<VisitorUploads />
	{:else}
		<!-- Its own, so that apps don't need one for the admin. -->
		<Tooltip.Provider>
			<MediaLibrary
				bind:page={listPage}
				bind:view
				{toolbar}
				bulkActions={canPublish || canDelete ? bulkActions : undefined}
				onselect={(item: MediaItem) => (dialog = { type: 'edit', item })}
			>
				{#snippet actions(item: MediaItem)}
					<MediaActions {item} ondelete={() => (dialog = { type: 'delete', item })} />
				{/snippet}
			</MediaLibrary>
		</Tooltip.Provider>
	{/if}
</AdminPage>

<UploadTasks {queue} onfinish={finishUpload} onfailure={reportFailure} />

<UploadDialog {queue} bind:open={uploading} onclose={() => queue.clearFailed()} />
{#if addingAlts}<AltsDialog onclose={() => (addingAlts = false)} />{/if}
{#if dialog?.type === 'edit'}
	<MediaDialog item={dialog.item} onclose={close} ondelete={askToDelete} />
{:else if dialog?.type === 'delete'}
	<DeleteMediaDialog item={dialog.item} onclose={close} />
{:else if dialog?.type === 'bulk'}
	<BulkMediaDialog
		action={dialog.action}
		items={dialog.items}
		selection={dialog.selection}
		onclose={close}
	/>
{/if}
