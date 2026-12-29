<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { goto } from '$app/navigation';
	import { findBlock, type CmsConfig } from '../../core/config.js';
	import { SHARED_BLOCKS_PATH } from '../../core/paths.js';
	import type { SharedBlockDraft } from '../../core/shared-blocks.js';
	import { saveSharedBlock } from '../../remote/admin-shared-blocks.remote.js';
	import ContentEditor from '../editor/ContentEditor.svelte';
	import DeleteSharedBlockDialog from './DeleteSharedBlockDialog.svelte';
	import PublishSharedBlockDialog from './PublishSharedBlockDialog.svelte';
	import RenameSharedBlockDialog from './RenameSharedBlockDialog.svelte';

	let { config, block }: { config: CmsConfig; block: SharedBlockDraft } = $props();

	const uid = $props.id();
	const save = saveSharedBlock.for(uid);

	const definition = $derived(findBlock(config, block.type)?.definition);
	let dialog = $state<'rename' | 'delete'>();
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
	title="Shared block {block.name}"
	back={{ href: SHARED_BLOCKS_PATH, label: 'Back to shared blocks' }}
	label={block.name}
	fields={definition?.fields ?? {}}
	data={block.data}
	status={block.status}
	{save}
	{deleted}
	empty={definition
		? 'This block has nothing to edit.'
		: "The site no longer has this kind of block, so visitors don't see it. Its content is kept."}
>
	{#snippet identity()}
		<input {...save.fields.id.as('hidden', block.id)} />
	{/snippet}
	{#snippet actions()}
		<Button.Root variant="outline" onclick={() => (dialog = 'rename')}>
			<PencilIcon data-icon="inline-start" /> Rename
		</Button.Root>
		<Button.Root variant="outline" onclick={() => (dialog = 'delete')}>
			<TrashIcon data-icon="inline-start" /> Delete
		</Button.Root>
	{/snippet}
	{#snippet publishDialog(onclose)}
		<PublishSharedBlockDialog {block} {onclose} />
	{/snippet}
</ContentEditor>

{#if dialog === 'rename'}
	<RenameSharedBlockDialog {block} onclose={() => (dialog = undefined)} />
{:else if dialog === 'delete'}
	<DeleteSharedBlockDialog {block} onclose={finishDelete} />
{/if}
