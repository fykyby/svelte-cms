<script lang="ts">
	import { Button, EmptyState, toast } from '@fykyby/svelte-ui';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import GlobeOffIcon from '@lucide/svelte/icons/globe-off';
	import LayersIcon from '@lucide/svelte/icons/layers';
	import SaveIcon from '@lucide/svelte/icons/save';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page as route } from '$app/state';
	import { findCollection, type CmsConfig } from '../../core/config.js';
	import { isShared } from '../../core/content.js';
	import type { BlockDefinition } from '../../core/definitions.js';
	import type { PageDraft } from '../../core/page-draft.js';
	import { readListQuery } from '../../core/pagination.js';
	import { pageListPath } from '../../core/paths.js';
	import type { SharedBlockInfo } from '../../core/shared-blocks.js';
	import { savePage } from '../../remote/admin-pages.remote.js';
	import { getSharedContent } from '../../remote/admin-shared-blocks.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import DeletePageDialog from '../pages/DeletePageDialog.svelte';
	import EditPageDialog from '../pages/EditPageDialog.svelte';
	import PublishDialog from '../pages/PublishDialog.svelte';
	import UnpublishDialog from '../pages/UnpublishDialog.svelte';
	import ShareBlockDialog from '../shared-blocks/ShareBlockDialog.svelte';
	import StatusBadge from '../StatusBadge.svelte';
	import AddBlock from './AddBlock.svelte';
	import BlockForm from './BlockForm.svelte';
	import BlockList from './BlockList.svelte';
	import BlockSettingsDialog from './BlockSettingsDialog.svelte';
	import ConfirmDialog from '../ConfirmDialog.svelte';
	import Toolbar from '../Toolbar.svelte';
	import ToolbarButton from '../ToolbarButton.svelte';
	import { EditorState, type EditorBlock, type OwnBlock } from './editor-state.svelte.js';
	import PreviewButton from '../preview/PreviewButton.svelte';
	import SharedBlockPanel from './SharedBlockPanel.svelte';
	import { showMistakes, submitDraft } from './submit-draft.js';
	import UnsavedGuard from './UnsavedGuard.svelte';

	let { config, page }: { config: CmsConfig; page: PageDraft } = $props();

	// The page is loaded again after each save. What is being edited must survive that.
	const collection = $derived(
		page.collection === null ? undefined : findCollection(config, page.collection)
	);
	const editor = untrack(() => new EditorState(config, page.blocks, collection));
	const save = savePage.for(untrack(() => page.id));

	const uid = $props.id();
	const listPath = $derived(pageListPath(readListQuery(route.url)));
	const current = $derived(editor.blocks[editor.index]);

	/** Shared blocks that were added since the page was last saved. */
	let addedShared = $state.raw<SharedBlockInfo[]>([]);
	const shared = $derived(
		new Map([...addedShared, ...page.sharedBlocks].map((block) => [block.id, block]))
	);
	const currentShared = $derived(
		current && isShared(current) ? shared.get(current.shared) : undefined
	);

	let dialog = $state.raw<
		| { type: 'settings' | 'publish' | 'unpublish' | 'delete' }
		| { type: 'block-settings'; block: EditorBlock; definition: BlockDefinition; label: string }
		| { type: 'share'; block: OwnBlock }
		| { type: 'remove'; index: number; label: string }
	>();
	const close = () => (dialog = undefined);

	/** Small screens show either the list of blocks or the form of one. */
	let formOpen = $state(false);
	/** Mistakes show after the first try to publish, not while someone is still typing. */
	let showIssues = $state(false);
	let formPane = $state<HTMLElement>();

	const form = save.enhance(async (form) => {
		const { content } = editor;
		if (!(await submitDraft(form)) || !save.result) return;

		editor.markSaved(content);
		toast.success('Draft saved');
	});

	async function askToPublish() {
		showIssues = editor.revealIssues();
		if (showIssues) {
			formOpen = true;
			await showMistakes(() => formPane);
		} else dialog = { type: 'publish' };
	}

	function openForm() {
		formOpen = true;
		window.scrollTo({ top: 0 });
	}

	function add(block: BlockDefinition) {
		editor.add(block);
		openForm();
	}

	function addShared(block: SharedBlockInfo) {
		addedShared = [...addedShared, block];
		editor.addShared(block.id);
		openForm();
	}

	/** The page uses the shared block that was just made from one of its own. */
	function useShared(id: string, block: SharedBlockInfo) {
		addedShared = [...addedShared, block];
		editor.share(id, block.id);
	}

	let detaching = $state(false);

	/** Copies the content of a shared block to the page. */
	async function detach(id: string, sharedId: string) {
		detaching = true;
		try {
			const { type, data } = await getSharedContent({ id: sharedId });
			editor.detach(id, type, data);
		} catch {
			toast.error('The shared block could not be copied');
		} finally {
			detaching = false;
		}
	}

	function openSettings(block: EditorBlock) {
		const info = isShared(block) ? shared.get(block.shared) : undefined;
		const definition = editor.definition(isShared(block) ? (info?.type ?? '') : block.type);
		if (!definition) return;
		dialog = { type: 'block-settings', block, definition, label: info?.name ?? definition.label };
	}

	const askToRemoveCurrent = (label: string) => askToRemove(editor.index, label);

	function askToRemove(index: number, label: string) {
		dialog = { type: 'remove', index, label };
	}

	function remove() {
		if (dialog?.type !== 'remove') return;
		editor.remove(dialog.index);
		formOpen = false;
	}

	/** There is nothing left to save then, so leaving must not ask about unsaved changes. */
	let deleted = $state(false);

	function finishDelete(isDeleted: boolean) {
		close();
		if (!isDeleted) return;

		deleted = true;
		// The Back button shouldn't lead to a page that is gone.
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(listPath, { replaceState: true });
	}
</script>

<UnsavedGuard unsaved={editor.unsaved && !deleted} />

<!-- Sent with the Save button in the toolbar. -->
<form {...form} id={uid} hidden>
	<input {...save.fields.id.as('hidden', page.id)} />
	<input {...save.fields.blocks.as('hidden', editor.content)} />
</form>

{#snippet actions()}
	<!-- Publishes what is saved, so that it never puts something live by surprise. -->
	<ToolbarButton
		label="Publish"
		Icon={GlobeIcon}
		variant="default"
		disabled={editor.unsaved || page.status === 'published'}
		onclick={askToPublish}
	/>
	<ToolbarButton
		label="Save"
		Icon={SaveIcon}
		type="submit"
		form={uid}
		loading={!!save.pending}
		disabled={!editor.unsaved}
	/>
	<PreviewButton target={page.preview} unsaved={editor.unsaved} />
	{#if page.status !== 'draft'}
		<ToolbarButton
			label="Unpublish"
			Icon={GlobeOffIcon}
			onclick={() => (dialog = { type: 'unpublish' })}
		/>
	{/if}
	<ToolbarButton
		label="Settings"
		Icon={SettingsIcon}
		onclick={() => (dialog = { type: 'settings' })}
	/>
	<!-- A page for the items of a collection has no address of its own. -->
	{#if page.status !== 'draft' && !page.collection}
		<ToolbarButton label="Visit page" Icon={ExternalLinkIcon} href={page.path} target="_blank" />
	{/if}
	<ToolbarButton label="Delete" Icon={TrashIcon} onclick={() => (dialog = { type: 'delete' })} />
{/snippet}

{#snippet status()}
	<span role="status"><StatusBadge status={editor.unsaved ? 'unsaved' : page.status} /></span>
{/snippet}

{#snippet addButton()}
	<AddBlock
		{config}
		collection={page.collection}
		class={current && 'w-full'}
		onadd={add}
		onaddshared={addShared}
	/>
{/snippet}

<AdminPage
	title="Page: {page.path}"
	back={{ href: listPath, label: 'Back to pages' }}
	{status}
	fill
>
	<Toolbar {actions} docked />

	{#if current}
		<div
			class={[
				'grid grid-cols-1 gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]',
				// Gets the height that is left, for the list and the form to scroll in.
				'cms-fill:min-h-0 cms-fill:flex-1 cms-fill:basis-0 cms-fill:grid-rows-[minmax(0,1fr)]',
				// So does the list when it is on its own. In a very low window it keeps room for a few blocks.
				!formOpen && 'max-lg:min-h-64 max-lg:flex-1 max-lg:basis-0 max-lg:grid-rows-[minmax(0,1fr)]'
			]}
		>
			<div class={['flex min-h-0 flex-col', formOpen && 'max-lg:hidden']}>
				<BlockList
					{config}
					{editor}
					{collection}
					{shared}
					{showIssues}
					{addButton}
					onopen={openForm}
					onremove={askToRemove}
				/>
			</div>
			<div
				bind:this={formPane}
				class={['flex min-h-0 flex-col gap-6', !formOpen && 'max-lg:hidden']}
			>
				<Button.Root
					variant="outline"
					class="self-start lg:hidden"
					onclick={() => (formOpen = false)}
				>
					<ArrowLeftIcon data-icon="inline-start" /> All blocks
				</Button.Root>
				{#key current.id}
					{#if isShared(current)}
						<SharedBlockPanel
							shared={currentShared}
							definition={currentShared && editor.definition(currentShared.type)}
							settings={current.settings}
							{detaching}
							onsettings={() => openSettings(current)}
							ondetach={() => detach(current.id, current.shared)}
							onremove={askToRemoveCurrent}
						/>
					{:else}
						<BlockForm
							{config}
							bind:block={() => current, (block) => (editor.blocks[editor.index] = block)}
							definition={editor.definition(current.type)}
							{collection}
							issues={(showIssues && editor.issues[current.id]) || {}}
							onsettings={() => openSettings(current)}
							onshare={() => (dialog = { type: 'share', block: current })}
							onremove={askToRemoveCurrent}
						/>
					{/if}
				{/key}
			</div>
		</div>
	{:else}
		<EmptyState.Root>
			<EmptyState.Icon><LayersIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={2}>This page is empty</EmptyState.Title>
				<EmptyState.Description>Add blocks to build it from top to bottom.</EmptyState.Description>
			</EmptyState.Header>
			<EmptyState.Actions>{@render addButton()}</EmptyState.Actions>
		</EmptyState.Root>
	{/if}
</AdminPage>

{#if dialog?.type === 'settings'}
	<EditPageDialog {config} {page} onclose={close} />
{:else if dialog?.type === 'publish'}
	<PublishDialog {page} onclose={close} />
{:else if dialog?.type === 'unpublish'}
	<UnpublishDialog {page} onclose={close} />
{:else if dialog?.type === 'delete'}
	<DeletePageDialog {page} onclose={finishDelete} />
{:else if dialog?.type === 'block-settings'}
	{const { id, settings } = $derived(dialog.block)}
	<BlockSettingsDialog
		label={dialog.label}
		definition={dialog.definition}
		{settings}
		onchange={(settings: Record<string, unknown>) => editor.changeSettings(id, settings)}
		onclose={close}
	/>
{:else if dialog?.type === 'share'}
	<ShareBlockDialog block={dialog.block} onshare={useShared} onclose={close} />
{:else if dialog?.type === 'remove'}
	<ConfirmDialog
		title="Remove “{dialog.label}”?"
		description="The block and its content are removed from the page once you save."
		action="Remove block"
		destructive
		onconfirm={remove}
		onclose={close}
	/>
{/if}
