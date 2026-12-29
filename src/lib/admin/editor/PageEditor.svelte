<script lang="ts">
	import { Button, EmptyState, toast } from '@fykyby/svelte-ui';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import GlobeOffIcon from '@lucide/svelte/icons/globe-off';
	import LayersIcon from '@lucide/svelte/icons/layers';
	import SaveIcon from '@lucide/svelte/icons/save';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import { untrack } from 'svelte';
	import { page as route } from '$app/state';
	import type { CmsConfig } from '../../core/config.js';
	import type { BlockDefinition } from '../../core/definitions.js';
	import type { PageDraft } from '../../core/page-draft.js';
	import { readListQuery } from '../../core/pagination.js';
	import { pageListPath } from '../../core/paths.js';
	import { savePage } from '../../remote/admin-pages.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import EditPageDialog from '../pages/EditPageDialog.svelte';
	import PublishDialog from '../pages/PublishDialog.svelte';
	import UnpublishDialog from '../pages/UnpublishDialog.svelte';
	import StatusBadge from '../StatusBadge.svelte';
	import AddBlock from './AddBlock.svelte';
	import BlockForm from './BlockForm.svelte';
	import BlockList from './BlockList.svelte';
	import ConfirmDialog from '../ConfirmDialog.svelte';
	import Toolbar from '../Toolbar.svelte';
	import { EditorState } from './editor-state.svelte.js';
	import { showMistakes, submitDraft } from './submit-draft.js';
	import UnsavedGuard from './UnsavedGuard.svelte';

	let { config, page }: { config: CmsConfig; page: PageDraft } = $props();

	// The page is loaded again after each save. What is being edited must survive that.
	const editor = untrack(() => new EditorState(config, page.blocks));
	const save = savePage.for(untrack(() => page.id));

	const uid = $props.id();
	const current = $derived(editor.blocks[editor.index]);
	const definition = $derived(current && editor.definition(current.type));

	let dialog = $state.raw<
		| { type: 'settings' | 'publish' | 'unpublish' }
		| { type: 'remove'; index: number; label: string }
	>();
	const close = () => (dialog = undefined);

	/** Small screens show either the list of blocks or the form of one. */
	let formOpen = $state(false);
	/** Mistakes show after the first try to publish, not while someone is still typing. */
	let showIssues = $state(false);
	let formPane = $state<HTMLElement>();
	/** The buttons take several rows on small screens, which leaves less room for the list. */
	let toolbarHeight = $state(40);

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

	function askToRemove(index: number) {
		const type = editor.blocks[index]?.type ?? '';
		dialog = { type: 'remove', index, label: editor.definition(type)?.label ?? type };
	}

	function remove() {
		if (dialog?.type !== 'remove') return;
		editor.remove(dialog.index);
		formOpen = false;
	}
</script>

<UnsavedGuard unsaved={editor.unsaved} />

<!-- Sent with the Save button in the toolbar. -->
<form {...form} id={uid} hidden>
	<input {...save.fields.id.as('hidden', page.id)} />
	<input {...save.fields.blocks.as('hidden', editor.content)} />
</form>

{#snippet actions()}
	<!-- Publishes what is saved, so that it never puts something live by surprise. -->
	<Button.Root disabled={editor.unsaved || page.status === 'published'} onclick={askToPublish}>
		<GlobeIcon data-icon="inline-start" /> Publish
	</Button.Root>
	<Button.Root
		type="submit"
		form={uid}
		variant="outline"
		loading={!!save.pending}
		disabled={!editor.unsaved}
	>
		<SaveIcon data-icon="inline-start" /> Save
	</Button.Root>
	{#if page.status !== 'draft'}
		<Button.Root variant="outline" onclick={() => (dialog = { type: 'unpublish' })}>
			<GlobeOffIcon data-icon="inline-start" /> Unpublish
		</Button.Root>
	{/if}
	<Button.Root variant="outline" onclick={() => (dialog = { type: 'settings' })}>
		<SettingsIcon data-icon="inline-start" /> Settings
	</Button.Root>
	{#if page.status !== 'draft'}
		<Button.Root href={page.path} target="_blank" variant="outline">
			<ExternalLinkIcon data-icon="inline-start" /> Visit page
		</Button.Root>
	{/if}
{/snippet}

{#snippet status()}
	<span role="status"><StatusBadge status={editor.unsaved ? 'unsaved' : page.status} /></span>
{/snippet}

<AdminPage
	title="Page {page.path}"
	back={{ href: pageListPath(readListQuery(route.url)), label: 'Back to pages' }}
	{status}
>
	<div bind:clientHeight={toolbarHeight}><Toolbar {actions} /></div>

	{#if current}
		<div
			style:--toolbar-height="{toolbarHeight}px"
			class="grid grid-cols-1 items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]"
		>
			<div class={['lg:contents', formOpen && 'max-lg:hidden']}>
				<BlockList {config} {editor} {showIssues} onopen={openForm} onremove={askToRemove} />
			</div>
			<div bind:this={formPane} class={['grid grid-cols-1 gap-3', !formOpen && 'max-lg:hidden']}>
				<Button.Root
					variant="outline"
					class="justify-self-start lg:hidden"
					onclick={() => (formOpen = false)}
				>
					<ArrowLeftIcon data-icon="inline-start" /> All blocks
				</Button.Root>
				{#key current.id}
					<BlockForm
						bind:block={editor.blocks[editor.index]}
						{definition}
						issues={(showIssues && editor.issues[current.id]) || {}}
						onremove={() => askToRemove(editor.index)}
					/>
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
			<EmptyState.Actions><AddBlock {config} onadd={add} /></EmptyState.Actions>
		</EmptyState.Root>
	{/if}
</AdminPage>

{#if dialog?.type === 'settings'}
	<EditPageDialog {config} {page} onclose={close} />
{:else if dialog?.type === 'publish'}
	<PublishDialog {page} onclose={close} />
{:else if dialog?.type === 'unpublish'}
	<UnpublishDialog {page} onclose={close} />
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
