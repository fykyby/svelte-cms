<script lang="ts">
	import { toast } from '@fykyby/svelte-ui';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import SaveIcon from '@lucide/svelte/icons/save';
	import { untrack, type Snippet } from 'svelte';
	import { findFieldIssues, readFields, type Fields } from '../../core/fields.js';
	import type { LayoutStatus } from '../../core/layout-draft.js';
	import type { PreviewTarget } from '../../core/preview.js';
	import AdminPage from '../AdminPage.svelte';
	import PreviewButton from '../preview/PreviewButton.svelte';
	import StatusBadge from '../StatusBadge.svelte';
	import Toolbar from '../Toolbar.svelte';
	import ToolbarButton from '../ToolbarButton.svelte';
	import FieldsForm from './FieldsForm.svelte';
	import FormPanel from './FormPanel.svelte';
	import { showMistakes, submitDraft, type DraftForm } from './submit-draft.js';
	import UnsavedGuard from './UnsavedGuard.svelte';

	interface SaveForm {
		enhance: (callback: (form: DraftForm) => Promise<void>) => object;
		fields: { data: { as: (type: 'hidden', value: string) => object } };
		readonly result?: unknown;
		readonly pending: number;
	}

	interface Props {
		title: string;
		back: { href: string; label: string };
		/** Names the form. */
		label: string;
		fields: Fields;
		/** As saved, so it may be older than the fields. */
		data: Record<string, unknown>;
		status: LayoutStatus;
		preview: PreviewTarget;
		save: SaveForm;
		/** The hidden input that says what is saved. */
		identity: Snippet;
		/** Shown above the fields, for what isn't part of the draft. */
		intro?: Snippet;
		/** Shown next to the form, or below it on small screens. */
		aside?: Snippet;
		/** Shown if there are no fields. */
		empty: string;
		/** Leaving no longer asks about unsaved changes, as there is nothing left to save. */
		deleted?: boolean;
		/** More buttons, after Publish, Save and Preview. */
		actions?: Snippet;
		publishDialog: Snippet<[onclose: () => void]>;
	}

	/** Edits the fields of something with a draft: a layout, a shared block or an item. */
	let {
		title,
		back,
		label,
		fields,
		data: savedData,
		status: savedStatus,
		preview,
		save,
		identity,
		intro,
		aside,
		empty,
		deleted = false,
		actions: moreActions,
		publishDialog
	}: Props = $props();

	const uid = $props.id();

	// The content is loaded again after each save. What is being edited must survive that.
	let data = $state<Record<string, unknown>>(untrack(() => readFields(fields, savedData)));
	const content = $derived(JSON.stringify(data));
	let saved = $state(untrack(() => content));
	const unsaved = $derived(content !== saved);

	const issues = $derived(findFieldIssues(fields, data));
	/** Mistakes show after the first try to publish, not while someone is still typing. */
	let showIssues = $state(false);
	let formPane = $state<HTMLElement>();
	let publishing = $state(false);

	const saveForm = untrack(() => save).enhance(async (form) => {
		const sent = content;
		if (!(await submitDraft(form)) || !save.result) return;

		saved = sent;
		toast.success('Draft saved');
	});

	async function askToPublish() {
		showIssues = Object.keys(issues).length > 0;
		if (showIssues) await showMistakes(() => formPane);
		else publishing = true;
	}
</script>

<UnsavedGuard unsaved={unsaved && !deleted} />

<!-- Sent with the Save button in the toolbar. -->
<form {...saveForm} id={uid} hidden>
	{@render identity()}
	<input {...save.fields.data.as('hidden', content)} />
</form>

{#snippet actions()}
	<!-- Publishes what is saved, so that it never puts something live by surprise. -->
	<ToolbarButton
		label="Publish"
		Icon={GlobeIcon}
		variant="default"
		disabled={unsaved || savedStatus === 'published' || savedStatus === 'empty'}
		onclick={askToPublish}
	/>
	<ToolbarButton
		label="Save"
		Icon={SaveIcon}
		type="submit"
		form={uid}
		loading={!!save.pending}
		disabled={!unsaved}
	/>
	<PreviewButton target={preview} {unsaved} />
	{@render moreActions?.()}
{/snippet}

{#snippet status()}
	<span role="status"><StatusBadge status={unsaved ? 'unsaved' : savedStatus} /></span>
{/snippet}

<AdminPage {title} {back} {status} fill>
	<Toolbar {actions} docked />

	<div
		class={[
			'grid grid-cols-1 gap-6',
			'cms-fill:min-h-0 cms-fill:flex-1 cms-fill:basis-0 cms-fill:grid-rows-[minmax(0,1fr)]',
			aside && 'lg:grid-cols-[minmax(0,1fr)_22rem]'
		]}
	>
		<div bind:this={formPane} class="flex flex-col cms-fill:min-h-0">
			<FormPanel {label}>
				{#if intro}<div class="mb-6 grid grid-cols-1 gap-6">{@render intro()}</div>{/if}
				{#if Object.keys(fields).length}
					<FieldsForm {fields} bind:values={data} issues={showIssues ? issues : {}} />
				{:else}
					<p class="text-muted-foreground">{empty}</p>
				{/if}
			</FormPanel>
		</div>
		{#if aside}
			<div class="flex flex-col cms-fill:min-h-0">{@render aside()}</div>
		{/if}
	</div>
</AdminPage>

{#if publishing}
	{@render publishDialog(() => (publishing = false))}
{/if}
