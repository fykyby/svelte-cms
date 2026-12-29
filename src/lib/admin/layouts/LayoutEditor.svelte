<script lang="ts">
	import { Button, Card, toast } from '@fykyby/svelte-ui';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import SaveIcon from '@lucide/svelte/icons/save';
	import { untrack } from 'svelte';
	import { findLayout, type CmsConfig } from '../../core/config.js';
	import { findFieldIssues, readFields } from '../../core/fields.js';
	import type { LayoutDraft } from '../../core/layout-draft.js';
	import { LAYOUTS_PATH } from '../../core/paths.js';
	import { saveLayout } from '../../remote/admin-layouts.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import FieldsForm from '../editor/FieldsForm.svelte';
	import { showMistakes, submitDraft } from '../editor/submit-draft.js';
	import UnsavedGuard from '../editor/UnsavedGuard.svelte';
	import StatusBadge from '../StatusBadge.svelte';
	import Toolbar from '../Toolbar.svelte';
	import PublishLayoutDialog from './PublishLayoutDialog.svelte';

	let { config, layout }: { config: CmsConfig; layout: LayoutDraft } = $props();

	const uid = $props.id();
	const save = saveLayout.for(uid);

	const fields = $derived(findLayout(config, layout.name)?.definition.fields ?? {});

	// The layout is loaded again after each save. What is being edited must survive that.
	let data = $state<Record<string, unknown>>(untrack(() => readFields(fields, layout.data)));
	const content = $derived(JSON.stringify(data));
	let saved = $state(untrack(() => content));
	const unsaved = $derived(content !== saved);

	const issues = $derived(findFieldIssues(fields, data));
	/** Mistakes show after the first try to publish, not while someone is still typing. */
	let showIssues = $state(false);
	let formPane = $state<HTMLElement>();
	let publishing = $state(false);

	const saveForm = save.enhance(async (form) => {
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

<UnsavedGuard {unsaved} />

<!-- Sent with the Save button in the toolbar. -->
<form {...saveForm} id={uid} hidden>
	<input {...save.fields.name.as('hidden', layout.name)} />
	<input {...save.fields.data.as('hidden', content)} />
</form>

{#snippet actions()}
	<!-- Publishes what is saved, so that it never puts something live by surprise. -->
	<Button.Root
		disabled={unsaved || layout.status === 'published' || layout.status === 'empty'}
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
{/snippet}

{#snippet status()}
	<span role="status"><StatusBadge status={unsaved ? 'unsaved' : layout.status} /></span>
{/snippet}

<AdminPage
	title="Layout {layout.label}"
	back={{ href: LAYOUTS_PATH, label: 'Back to layouts' }}
	{status}
>
	<Toolbar {actions} />

	<section bind:this={formPane} aria-label={layout.label}>
		<Card.Root>
			<div class="px-(--card-padding)">
				{#if Object.keys(fields).length}
					<FieldsForm {fields} bind:values={data} issues={showIssues ? issues : {}} />
				{:else}
					<p class="text-muted-foreground">This layout has nothing to edit.</p>
				{/if}
			</div>
		</Card.Root>
	</section>
</AdminPage>

{#if publishing}
	<PublishLayoutDialog {layout} onclose={() => (publishing = false)} />
{/if}
