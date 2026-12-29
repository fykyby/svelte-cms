<script lang="ts">
	import { Button, Card, toast } from '@fykyby/svelte-ui';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import SaveIcon from '@lucide/svelte/icons/save';
	import { untrack, type Snippet } from 'svelte';
	import { findFieldIssues, readFields, type Fields } from '../../core/fields.js';
	import type { LayoutStatus } from '../../core/layout-draft.js';
	import AdminPage from '../AdminPage.svelte';
	import StatusBadge from '../StatusBadge.svelte';
	import Toolbar from '../Toolbar.svelte';
	import FieldsForm from './FieldsForm.svelte';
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
		save: SaveForm;
		/** The hidden input that says what is saved. */
		identity: Snippet;
		/** Shown if there are no fields. */
		empty: string;
		/** Leaving no longer asks about unsaved changes, as there is nothing left to save. */
		deleted?: boolean;
		/** More buttons, after Publish and Save. */
		actions?: Snippet;
		publishDialog: Snippet<[onclose: () => void]>;
	}

	/** Edits content that has a draft and is shared by several pages: a layout or a shared block. */
	let {
		title,
		back,
		label,
		fields,
		data: savedData,
		status: savedStatus,
		save,
		identity,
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
	<Button.Root
		disabled={unsaved || savedStatus === 'published' || savedStatus === 'empty'}
		onclick={askToPublish}
	>
		<GlobeIcon data-icon="inline-start" /> Publish
	</Button.Root>
	<Button.Root
		type="submit"
		form={uid}
		variant="outline"
		loading={!!save.pending}
		disabled={!unsaved}
	>
		<SaveIcon data-icon="inline-start" /> Save
	</Button.Root>
	{@render moreActions?.()}
{/snippet}

{#snippet status()}
	<span role="status"><StatusBadge status={unsaved ? 'unsaved' : savedStatus} /></span>
{/snippet}

<AdminPage {title} {back} {status}>
	<Toolbar {actions} />

	<section bind:this={formPane} aria-label={label}>
		<Card.Root>
			<div class="px-(--card-padding)">
				{#if Object.keys(fields).length}
					<FieldsForm {fields} bind:values={data} issues={showIssues ? issues : {}} />
				{:else}
					<p class="text-muted-foreground">{empty}</p>
				{/if}
			</div>
		</Card.Root>
	</section>
</AdminPage>

{#if publishing}
	{@render publishDialog(() => (publishing = false))}
{/if}
