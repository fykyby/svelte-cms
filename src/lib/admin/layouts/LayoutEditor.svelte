<script lang="ts">
	import { Button, Card, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { findLayout, type CmsConfig } from '../../core/config.js';
	import { findFieldIssues, readFields } from '../../core/fields.js';
	import type { LayoutDraft } from '../../core/layout-draft.js';
	import { LAYOUTS_PATH } from '../../core/paths.js';
	import { publishLayout, saveLayout } from '../../remote/admin-layouts.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import FieldsForm from '../editor/FieldsForm.svelte';
	import { showMistakes, submitDraft } from '../editor/submit-draft.js';
	import UnsavedGuard from '../editor/UnsavedGuard.svelte';
	import StatusBadge from '../StatusBadge.svelte';

	let { config, layout }: { config: CmsConfig; layout: LayoutDraft } = $props();

	const uid = $props.id();
	const save = saveLayout.for(uid);
	const publish = publishLayout.for(uid);

	const fields = $derived(findLayout(config, layout.name)?.definition.fields ?? {});

	// The layout is loaded again after each save. What is being edited must survive that.
	let data = $state<Record<string, unknown>>(untrack(() => readFields(fields, layout.data)));
	const content = $derived(JSON.stringify(data));
	let saved = $state(untrack(() => content));
	const unsaved = $derived(content !== saved);

	const issues = $derived(findFieldIssues(fields, data));
	/** Mistakes show after the first try to save, not while someone is still typing. */
	let showIssues = $state(false);
	let formPane = $state<HTMLElement>();

	const saveForm = save.enhance(async (form) => {
		if (Object.keys(issues).length) {
			showIssues = true;
			await showMistakes(() => formPane);
			return;
		}

		const sent = content;
		if (!(await submitDraft(form)) || !save.result) return;

		saved = sent;
		showIssues = false;
		toast.success('Draft saved');
	});

	const publishForm = publish.enhance(async (form) => {
		if (await form.submit()) {
			if (publish.result) toast.success(`${layout.label} is live`);
		} else {
			toast.error(form.fields.allIssues()?.[0]?.message ?? 'The layout could not be published');
		}
	});
</script>

<UnsavedGuard {unsaved} />

<!-- Sent with the Save button in the header. -->
<form {...saveForm} id={uid} hidden>
	<input {...save.fields.name.as('hidden', layout.name)} />
	<input {...save.fields.data.as('hidden', content)} />
</form>

{#snippet actions()}
	<Button.Root
		type="submit"
		form={uid}
		variant="outline"
		loading={!!save.pending}
		disabled={!unsaved}
	>
		Save
	</Button.Root>
	<form {...publishForm}>
		<input {...publish.fields.name.as('hidden', layout.name)} />
		<Button.Root
			type="submit"
			loading={!!publish.pending}
			disabled={unsaved || layout.status === 'published' || layout.status === 'empty'}
		>
			Publish
		</Button.Root>
	</form>
{/snippet}

{#snippet status()}
	<span role="status"><StatusBadge status={unsaved ? 'unsaved' : layout.status} /></span>
{/snippet}

<AdminPage
	title={layout.label}
	back={{ href: LAYOUTS_PATH, label: 'Back to layouts' }}
	{status}
	{actions}
>
	<section bind:this={formPane} aria-label={layout.label} class="grid grid-cols-1 gap-6">
		<p class="text-subhead text-muted-foreground">
			Shared by every page that uses this layout. Publishing changes all of them.
		</p>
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
