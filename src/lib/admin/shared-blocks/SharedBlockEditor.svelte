<script lang="ts">
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { goto } from '$app/navigation';
	import { m } from '../../paraglide/messages.js';
	import { findBlock, type CmsConfig } from '../../core/config.js';
	import { SHARED_BLOCKS_PATH } from '../../core/paths.js';
	import type { SharedBlockDraft } from '../../core/shared-blocks.js';
	import {
		discardSharedBlockDraft,
		getSharedBlockDraft,
		saveSharedBlock
	} from '../../remote/admin-shared-blocks.remote.js';
	import { getAccess } from '../access.js';
	import ContentEditor from '../editor/ContentEditor.svelte';
	import DiscardDialog from '../editor/DiscardDialog.svelte';
	import ToolbarButton from '../ToolbarButton.svelte';
	import DeleteSharedBlockDialog from './DeleteSharedBlockDialog.svelte';
	import DuplicateSharedBlockDialog from './DuplicateSharedBlockDialog.svelte';
	import PublishSharedBlockDialog from './PublishSharedBlockDialog.svelte';
	import RenameSharedBlockDialog from './RenameSharedBlockDialog.svelte';

	let { config, block }: { config: CmsConfig; block: SharedBlockDraft } = $props();

	async function reload() {
		await getSharedBlockDraft(block.id).refresh();
		return getSharedBlockDraft(block.id);
	}

	const access = getAccess();
	const canEdit = $derived(access.can('shared-blocks.edit'));
	const uid = $props.id();
	const save = saveSharedBlock.for(uid);
	const discard = discardSharedBlockDraft.for(uid);

	const definition = $derived(findBlock(config, block.type)?.definition);
	let dialog = $state<'duplicate' | 'rename' | 'delete'>();
	let deleted = $state(false);

	function finishDelete(isDeleted: boolean) {
		dialog = undefined;
		if (!isDeleted) return;

		deleted = true;
		// The Back button shouldn't lead to a block that is gone.
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(SHARED_BLOCKS_PATH, { replaceState: true });
	}
</script>

<ContentEditor
	{config}
	target={{ kind: 'sharedBlock', id: block.id }}
	{reload}
	title={m.shared_block_title({ name: block.name })}
	back={{ href: SHARED_BLOCKS_PATH, label: m.back_to_shared_blocks() }}
	label={block.name}
	fields={definition?.fields ?? {}}
	data={block.data}
	revision={block.revision}
	status={block.status}
	preview={block.preview}
	onduplicate={() => (dialog = 'duplicate')}
	{save}
	canSave={canEdit}
	canPublish={access.can('shared-blocks.publish')}
	{deleted}
	empty={definition ? m.this_block_has_nothing_to_edit() : m.the_site_no_longer_has_this_kind_of()}
>
	{#snippet identity()}
		<input {...save.fields.id.as('hidden', block.id)} />
	{/snippet}
	{#snippet actions()}
		{#if canEdit}
			<ToolbarButton label={m.rename()} Icon={PencilIcon} onclick={() => (dialog = 'rename')} />
		{/if}
		{#if access.can('shared-blocks.delete')}
			<ToolbarButton label={m.delete_()} Icon={TrashIcon} onclick={() => (dialog = 'delete')} />
		{/if}
	{/snippet}
	{#snippet publishDialog(options)}
		<PublishSharedBlockDialog {block} {...options} />
	{/snippet}
	{#snippet discardDialog(options)}
		<DiscardDialog name={block.name} {discard} {...options}>
			<input {...discard.fields.id.as('hidden', block.id)} />
		</DiscardDialog>
	{/snippet}
</ContentEditor>

{#if dialog === 'duplicate'}
	<DuplicateSharedBlockDialog {block} onclose={() => (dialog = undefined)} />
{:else if dialog === 'rename'}
	<RenameSharedBlockDialog {block} onclose={() => (dialog = undefined)} />
{:else if dialog === 'delete'}
	<DeleteSharedBlockDialog {block} onclose={finishDelete} />
{/if}
