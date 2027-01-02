<script lang="ts">
	import { untrack } from 'svelte';
	import type { MediaAccess, MediaItem } from '../../core/media.js';
	import { describeUsage } from '../../core/usage.js';
	import {
		deleteMediaFiles,
		getMediaUsage,
		listMedia,
		setMediaAccess
	} from '../../remote/admin-media.remote.js';
	import { getAccess } from '../access.js';
	import type { AccessAction } from '../bulk/bulk-action.js';
	import BulkDialog from '../bulk/BulkDialog.svelte';
	import type { Selection } from '../bulk/selection.svelte.js';
	import AccessSelect from './AccessSelect.svelte';

	interface Props {
		action: 'delete' | AccessAction;
		items: MediaItem[];
		selection: Selection<MediaItem>;
		onclose: () => void;
	}

	let { action, items, selection, onclose }: Props = $props();

	const REMOTES = { delete: deleteMediaFiles, access: setMediaAccess };

	/** Something that changes them, and nothing that shows private ones to everyone by mistake. */
	let access = $state<MediaAccess>(
		untrack(() => {
			if (getAccess().can('private-media.view')) {
				return items.every(({ access }) => access === 'private') ? 'public' : 'private';
			}
			return items.every(({ access }) => access === 'public') ? 'logged-in' : 'public';
		})
	);

	const places = $derived(
		action === 'delete' ? describeUsage(await getMediaUsage(items.map(({ id }) => id))) : ''
	);
	const losesAddress = $derived(
		access !== 'public' && items.some(({ access }) => access === 'public')
	);
</script>

{#snippet accessField(name: string)}
	<AccessSelect {name} isImage={items.every(({ image }) => image)} bind:value={access} />
{/snippet}

<BulkDialog
	{action}
	rows={items}
	noun={{ one: 'file', many: 'files' }}
	remote={REMOTES[action]}
	list={listMedia}
	{selection}
	access={action === 'access' ? accessField : undefined}
	{onclose}
>
	{#if action === 'access'}
		This works at once.
		{#if losesAddress}
			The old addresses of public files stop working. Browsers and other sites can still have copies
			from before.
		{/if}
	{:else if places}
		They will disappear from {places} at once. You can't undo this.
	{:else}
		They aren't used anywhere. You can't undo this.
	{/if}
</BulkDialog>
