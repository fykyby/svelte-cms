<script lang="ts">
	import { Button, EmptyState, toast } from '@fykyby/svelte-ui';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import LayersIcon from '@lucide/svelte/icons/layers';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page as route } from '$app/state';
	import { m } from '../../paraglide/messages.js';
	import { getLabel } from '../../core/labels.js';
	import { findCollection, type CmsConfig } from '../../core/config.js';
	import { omitConnected } from '../../core/connections.js';
	import { isShared, type PageBlock } from '../../core/content.js';
	import type { BlockDefinition } from '../../core/definitions.js';
	import type { PageDraft } from '../../core/page-draft.js';
	import { readPageListQuery } from '../../core/page-lists.js';
	import { pageListPath } from '../../core/paths.js';
	import type { Choices } from '../../core/merge.js';
	import { hasPassage } from '../../core/text/passages.js';
	import type { NewerDraft } from '../../core/revisions.js';
	import type { SharedBlockInfo } from '../../core/shared-blocks.js';
	import { discardPageDraft, getPageDraft, savePage } from '../../remote/admin-pages.remote.js';
	import { getSharedContent } from '../../remote/admin-shared-blocks.remote.js';
	import { getAccess } from '../access.js';
	import AdminPage from '../AdminPage.svelte';
	import { announceMerge } from '../conflicts/announce-merge.js';
	import ConflictDialog from '../conflicts/ConflictDialog.svelte';
	import { describeBlockChanges, type DescribedConflict } from '../conflicts/describe-changes.js';
	import DeletePageDialog from '../pages/DeletePageDialog.svelte';
	import DuplicatePageDialog from '../pages/DuplicatePageDialog.svelte';
	import EditPageDialog from '../pages/EditPageDialog.svelte';
	import PublishDialog from '../pages/PublishDialog.svelte';
	import UnpublishDialog from '../pages/UnpublishDialog.svelte';
	import { makeRoomSmoothly } from '../seo/make-room.svelte.js';
	import { SeoView } from '../seo/seo-view.svelte.js';
	import SeoPanel from '../seo/SeoPanel.svelte';
	import ShareBlockDialog from '../shared-blocks/ShareBlockDialog.svelte';
	import StatusBadge from '../StatusBadge.svelte';
	import AddBlock from './AddBlock.svelte';
	import BlockForm from './BlockForm.svelte';
	import BlockList from './BlockList.svelte';
	import BlockSettingsDialog from './BlockSettingsDialog.svelte';
	import ConfirmDialog from '../ConfirmDialog.svelte';
	import Toolbar from '../Toolbar.svelte';
	import { DraftWatch } from '../presence/draft-watch.svelte.js';
	import NewerAlert from '../presence/NewerAlert.svelte';
	import PresenceBadge from '../presence/PresenceBadge.svelte';
	import ToolbarButton from '../ToolbarButton.svelte';
	import DiscardDialog from './DiscardDialog.svelte';
	import EditorActions from './EditorActions.svelte';
	import {
		EditorState,
		ORDER,
		type BlockConflicts,
		type EditorBlock,
		type OwnBlock
	} from './editor-state.svelte.js';
	import ReadOnlyNote from './ReadOnlyNote.svelte';
	import SharedBlockPanel from './SharedBlockPanel.svelte';
	import { showMistakes, submitDraft } from './submit-draft.js';
	import UnsavedGuard from './UnsavedGuard.svelte';

	let { config, page }: { config: CmsConfig; page: PageDraft } = $props();

	// The page is loaded again after each save. What is being edited must survive that.
	const collection = $derived(
		page.collection === null ? undefined : findCollection(config, page.collection)
	);
	const editor = untrack(() => new EditorState(config, page.blocks, collection, page.revision));
	const save = savePage.for(untrack(() => page.id));
	const discard = discardPageDraft.for(untrack(() => page.id));
	const watch = untrack(() => new DraftWatch({ kind: 'page', id: page.id }));

	const access = getAccess();
	const canEdit = $derived(access.can('pages.edit'));
	const canPublish = $derived(access.can('pages.publish'));
	const canShare = $derived(access.can('shared-blocks.edit'));

	const uid = $props.id();
	const listPath = $derived(pageListPath(readPageListQuery(route.url)));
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
		| { type: 'settings' | 'publish' | 'discard' | 'unpublish' | 'duplicate' | 'delete' }
		| { type: 'block-settings'; block: EditorBlock; definition: BlockDefinition; label: string }
		| { type: 'share'; block: OwnBlock }
		| { type: 'remove'; index: number; label: string }
		| { type: 'conflicts'; newer: NewerDraft<PageBlock[]>; conflicts: DescribedConflict[] }
	>();
	const close = () => (dialog = undefined);

	/** Small screens show either the list of blocks or the form of one. */
	let formOpen = $state(false);
	/** Mistakes show after the first try to publish, not while someone is still typing. */
	let showIssues = $state(false);
	let formPane = $state<HTMLElement>();
	const seo = new SeoView();
	// The items of a collection have panels of their own.
	const seoOpen = $derived(seo.open && !page.collection);
	makeRoomSmoothly(
		() => seoOpen,
		() => formPane
	);

	const form = save.enhance(async (form) => {
		const { content } = editor;
		if (!(await submitDraft(form)) || !save.result) return;

		const { newer } = save.result;
		if (newer) return merge(newer);
		editor.markSaved(content, save.result.revision);
		toast.success(m.draft_saved());
	});

	async function reload(): Promise<NewerDraft<PageBlock[]>> {
		await getPageDraft(page.id).refresh();
		const { revision, blocks } = await getPageDraft(page.id);
		return { revision, content: blocks };
	}

	const loadNewer = async () => merge(await reload());

	async function restore() {
		editor.restore(await reload());
		showIssues = false;
	}

	/** Combines the page with what someone else saved, and asks about what both changed. */
	function merge(newer: NewerDraft<PageBlock[]>, choices?: Choices) {
		const conflicts = describeConflicts(editor.merge(newer, choices));
		if (conflicts.length) dialog = { type: 'conflicts', newer, conflicts };
		else announceMerge(editor.unsaved);
	}

	function describeConflicts({ blocks, order }: BlockConflicts): DescribedConflict[] {
		const described = blocks.map(({ key, base, mine, theirs }) => {
			const block = mine ?? theirs ?? base;
			const info = block && isShared(block) ? shared.get(block.shared) : undefined;
			const definition = block && !isShared(block) ? editor.definition(block.type) : undefined;
			const describe = (side: typeof base) =>
				describeBlockChanges(
					side && !isShared(side) ? editor.definition(side.type) : undefined,
					base,
					side
				);
			return {
				key,
				label: definition ? getLabel(definition) : (info?.name ?? m.block()),
				mine: describe(mine),
				theirs: describe(theirs)
			};
		});
		return order
			? [...described, { key: ORDER, label: m.order_of_the_blocks(), mine: [], theirs: [] }]
			: described;
	}

	async function askToPublish() {
		showIssues = editor.revealIssues();
		if (showIssues) {
			formOpen = true;
			seo.uncoverForm();
			await showMistakes(() => formPane);
		} else dialog = { type: 'publish' };
	}

	function openForm() {
		formOpen = true;
		window.scrollTo({ top: 0 });
	}

	/** Opens the block that has a passage of the text. */
	function showPassage(passage: string) {
		const isIn = (block: EditorBlock | undefined) =>
			!!block &&
			!isShared(block) &&
			hasPassage(omitConnected(block.data, block.connections), passage);
		const block = isIn(current) ? current : editor.blocks.find(isIn);
		if (block) {
			editor.select(block.id);
			formOpen = true;
		}
		void seo.show(passage, !!block, () => formPane);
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
			toast.error(m.the_shared_block_could_not_be_copied());
		} finally {
			detaching = false;
		}
	}

	function openSettings(block: EditorBlock) {
		const info = isShared(block) ? shared.get(block.shared) : undefined;
		const definition = editor.definition(isShared(block) ? (info?.type ?? '') : block.type);
		if (!definition) return;
		dialog = {
			type: 'block-settings',
			block,
			definition,
			label: info?.name ?? getLabel(definition)
		};
	}

	function duplicate(index: number, label: string) {
		editor.duplicate(index);
		// Its form looks just like the one before it.
		toast.success(m.was_duplicated({ label }));
	}

	const duplicateCurrent = (label: string) => duplicate(editor.index, label);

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
	<input {...save.fields.revision.as('hidden', editor.revision)} />
	<input {...save.fields.blocks.as('hidden', editor.content)} />
</form>

{#snippet actions()}
	<!-- A page for the items of a collection has no address of its own. -->
	<EditorActions
		form={canEdit ? uid : undefined}
		saving={!!save.pending}
		unsaved={editor.unsaved}
		publishable={page.status !== 'published'}
		onpublish={canPublish ? askToPublish : undefined}
		ondiscard={!canEdit || page.status === 'draft'
			? undefined
			: () => (dialog = { type: 'discard' })}
		onunpublish={!canPublish || page.status === 'draft'
			? undefined
			: () => (dialog = { type: 'unpublish' })}
		preview={page.preview}
		livePath={page.status === 'draft' || page.collection ? undefined : page.path}
		onseo={page.collection || !seo.allowed ? undefined : seo.toggle}
		{seoOpen}
		onduplicate={!canEdit || page.collection ? undefined : () => (dialog = { type: 'duplicate' })}
	>
		{#if canEdit}
			<ToolbarButton
				label={m.settings()}
				Icon={SettingsIcon}
				onclick={() => (dialog = { type: 'settings' })}
			/>
		{/if}
		{#if access.can('pages.delete')}
			<ToolbarButton
				label={m.delete_()}
				Icon={TrashIcon}
				onclick={() => (dialog = { type: 'delete' })}
			/>
		{/if}
	</EditorActions>
{/snippet}

{#snippet status()}
	<PresenceBadge others={watch.activity?.others ?? []} />
	<span role="status"><StatusBadge status={editor.unsaved ? 'unsaved' : page.status} /></span>
{/snippet}

{#snippet addButton()}
	{#if canEdit}
		<AddBlock
			{config}
			collection={page.collection}
			class={current && 'w-full'}
			onadd={add}
			onaddshared={addShared}
		/>
	{/if}
{/snippet}

{#snippet emptyPage()}
	<EmptyState.Root>
		<EmptyState.Icon><LayersIcon /></EmptyState.Icon>
		<EmptyState.Header>
			<EmptyState.Title level={2}>{m.this_page_is_empty()}</EmptyState.Title>
			{#if canEdit}
				<EmptyState.Description>{m.add_blocks_to_build_it_from_top()}</EmptyState.Description>
			{/if}
		</EmptyState.Header>
		<EmptyState.Actions>{@render addButton()}</EmptyState.Actions>
	</EmptyState.Root>
{/snippet}

<AdminPage
	title={m.page_title({ path: page.path })}
	back={{ href: listPath, label: m.back_to_pages() }}
	{status}
	fill
>
	<Toolbar {actions} docked />
	{#if !canEdit}<ReadOnlyNote />{/if}
	<NewerAlert
		activity={watch.activity}
		revision={editor.revision}
		saving={!!save.pending || dialog?.type === 'discard'}
		unsaved={editor.unsaved}
		onload={loadNewer}
	/>

	{#if current || seoOpen}
		<div
			class={[
				'grid grid-cols-1 gap-6',
				// The panel for SEO takes the place of the list, unless there is room for both. On small
				// screens, it takes the place of everything.
				seoOpen
					? 'lg:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[18rem_minmax(0,1fr)_22rem]'
					: 'lg:grid-cols-[18rem_minmax(0,1fr)]',
				// Gets the height that is left, for the list and the form to scroll in.
				'cms-fill:min-h-0 cms-fill:flex-1 cms-fill:basis-0 cms-fill:grid-rows-[minmax(0,1fr)]',
				// So does the list when it is on its own. In a very low window it keeps room for a few blocks.
				!formOpen &&
					!seoOpen &&
					'max-lg:min-h-64 max-lg:flex-1 max-lg:basis-0 max-lg:grid-rows-[minmax(0,1fr)]'
			]}
		>
			{#if current}
				<div
					class={[
						'flex min-h-0 flex-col',
						formOpen && 'max-lg:hidden',
						seoOpen && 'max-2xl:hidden'
					]}
				>
					<BlockList
						{config}
						{editor}
						{collection}
						{shared}
						{showIssues}
						{addButton}
						onopen={openForm}
						{detaching}
						readOnly={!canEdit}
						onshare={canShare
							? (block: OwnBlock) => (dialog = { type: 'share', block })
							: undefined}
						ondetach={detach}
						onsettings={openSettings}
						onduplicate={duplicate}
						onremove={askToRemove}
					/>
				</div>
				<div
					bind:this={formPane}
					class={['flex min-h-0 flex-col gap-6', (!formOpen || seoOpen) && 'max-lg:hidden']}
				>
					<Button.Root
						variant="outline"
						class="self-start lg:hidden"
						onclick={() => (formOpen = false)}
					>
						<ArrowLeftIcon data-icon="inline-start" />
						{m.all_blocks()}
					</Button.Root>
					{#key `${current.id} ${editor.merges}`}
						{#if isShared(current)}
							<SharedBlockPanel
								shared={currentShared}
								definition={currentShared && editor.definition(currentShared.type)}
								settings={current.settings}
								{detaching}
								readOnly={!canEdit}
								onsettings={() => openSettings(current)}
								ondetach={() => detach(current.id, current.shared)}
								onduplicate={duplicateCurrent}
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
								readOnly={!canEdit}
								onshare={canShare ? () => (dialog = { type: 'share', block: current }) : undefined}
								onduplicate={duplicateCurrent}
								onremove={askToRemoveCurrent}
							/>
						{/if}
					{/key}
				</div>
			{:else}
				<div class="max-lg:hidden 2xl:col-span-2">{@render emptyPage()}</div>
			{/if}
			{#if seoOpen}
				<div class="flex flex-col cms-fill:min-h-0">
					<SeoPanel
						{config}
						target={{ kind: 'page', id: page.id }}
						preview={page.preview}
						livePath={page.status === 'draft' ? undefined : page.path}
						draft={page}
						unsaved={editor.unsaved}
						passage={seo.passage?.text}
						onchoose={showPassage}
						onclose={seo.close}
					/>
				</div>
			{/if}
		</div>
	{:else}
		{@render emptyPage()}
	{/if}
</AdminPage>

{#if dialog?.type === 'settings'}
	<EditPageDialog {config} {page} onclose={close} />
{:else if dialog?.type === 'publish'}
	<PublishDialog {page} revision={editor.revision} onnewer={merge} onclose={close} />
{:else if dialog?.type === 'discard'}
	<DiscardDialog
		name={page.path}
		{discard}
		revision={editor.revision}
		onnewer={merge}
		ondiscard={restore}
		onclose={close}
	>
		<input {...discard.fields.id.as('hidden', page.id)} />
	</DiscardDialog>
{:else if dialog?.type === 'unpublish'}
	<UnpublishDialog {page} onclose={close} />
{:else if dialog?.type === 'duplicate'}
	<DuplicatePageDialog {config} {page} list={readPageListQuery(route.url)} onclose={close} />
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
{:else if dialog?.type === 'conflicts'}
	{const { newer, conflicts } = $derived(dialog)}
	<ConflictDialog
		{conflicts}
		onresolve={(choices: Choices) => merge(newer, choices)}
		onclose={close}
	/>
{:else if dialog?.type === 'remove'}
	<ConfirmDialog
		title={m.remove_label({ label: dialog.label })}
		description={m.the_block_and_its_content_are_removed()}
		action={m.remove_block()}
		destructive
		onconfirm={remove}
		onclose={close}
	/>
{/if}
