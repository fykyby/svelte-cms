<script lang="ts">
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import GlobeOffIcon from '@lucide/svelte/icons/globe-off';
	import LinkIcon from '@lucide/svelte/icons/link';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { goto } from '$app/navigation';
	import { page as route } from '$app/state';
	import type { ItemDraft } from '../../core/collections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { readListQuery } from '../../core/pagination.js';
	import { collectionPath } from '../../core/paths.js';
	import { saveItem } from '../../remote/admin-collections.remote.js';
	import ContentEditor from '../editor/ContentEditor.svelte';
	import ToolbarButton from '../ToolbarButton.svelte';
	import DeleteItemDialog from './DeleteItemDialog.svelte';
	import MoveItemDialog from './MoveItemDialog.svelte';
	import PublishItemDialog from './PublishItemDialog.svelte';
	import UnpublishItemDialog from './UnpublishItemDialog.svelte';

	let { collection, item }: { collection: CollectionDefinition; item: ItemDraft } = $props();

	const uid = $props.id();
	const save = saveItem.for(uid);

	const listPath = $derived(collectionPath(collection.name, readListQuery(route.url)));
	let dialog = $state<'move' | 'unpublish' | 'delete'>();
	const close = () => (dialog = undefined);
	let deleted = $state(false);

	function finishDelete(isDeleted: boolean) {
		close();
		if (!isDeleted) return;

		deleted = true;
		// The Back button shouldn't lead to an item that is gone.
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(listPath, { replaceState: true });
	}
</script>

<ContentEditor
	title="{collection.itemLabel} {item.title}"
	back={{ href: listPath, label: `Back to ${collection.label}` }}
	label={collection.itemLabel}
	fields={collection.fields}
	data={item.data}
	status={item.status}
	{save}
	{deleted}
	empty="This collection has no fields."
>
	{#snippet identity()}
		<input {...save.fields.id.as('hidden', item.id)} />
	{/snippet}
	{#snippet actions()}
		{#if item.status !== 'draft'}
			<ToolbarButton label="Unpublish" Icon={GlobeOffIcon} onclick={() => (dialog = 'unpublish')} />
		{/if}
		<ToolbarButton label="Change slug" Icon={LinkIcon} onclick={() => (dialog = 'move')} />
		{#if item.status !== 'draft' && item.path}
			<ToolbarButton label="Visit page" Icon={ExternalLinkIcon} href={item.path} target="_blank" />
		{/if}
		<ToolbarButton label="Delete" Icon={TrashIcon} onclick={() => (dialog = 'delete')} />
	{/snippet}
	{#snippet publishDialog(onclose)}
		<PublishItemDialog {item} {onclose} />
	{/snippet}
</ContentEditor>

{#if dialog === 'move'}
	<MoveItemDialog {item} onclose={close} />
{:else if dialog === 'unpublish'}
	<UnpublishItemDialog {item} onclose={close} />
{:else if dialog === 'delete'}
	<DeleteItemDialog {item} onclose={finishDelete} />
{/if}
