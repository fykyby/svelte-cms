<script lang="ts">
	import { Tooltip } from '@fykyby/svelte-ui';
	import type { MediaItem } from '../../core/media.js';
	import AdminPage from '../AdminPage.svelte';
	import DeleteMediaDialog from './DeleteMediaDialog.svelte';
	import MediaActions from './MediaActions.svelte';
	import MediaDialog from './MediaDialog.svelte';
	import MediaLibrary from './MediaLibrary.svelte';

	let dialog = $state.raw<{ type: 'edit' | 'delete'; item: MediaItem }>();
	const close = () => (dialog = undefined);
	const askToDelete = () => (dialog &&= { type: 'delete', item: dialog.item });
</script>

<AdminPage title="Media">
	<!-- Its own, so that apps don't need one for the admin. -->
	<Tooltip.Provider>
		<MediaLibrary onselect={(item: MediaItem) => (dialog = { type: 'edit', item })}>
			{#snippet actions(item: MediaItem)}
				<MediaActions {item} ondelete={() => (dialog = { type: 'delete', item })} />
			{/snippet}
		</MediaLibrary>
	</Tooltip.Provider>
</AdminPage>

{#if dialog?.type === 'edit'}
	<MediaDialog item={dialog.item} onclose={close} ondelete={askToDelete} />
{:else if dialog?.type === 'delete'}
	<DeleteMediaDialog item={dialog.item} onclose={close} />
{/if}
