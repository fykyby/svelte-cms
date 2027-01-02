<script lang="ts">
	import { toast } from '@fykyby/svelte-ui';
	import { untrack, type Snippet } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import { findFieldIssues, readFields, type Fields } from '../../core/fields.js';
	import type { CmsConfig } from '../../core/config.js';
	import type { LayoutStatus } from '../../core/layout-draft.js';
	import { mergeRecords, type Choices } from '../../core/merge.js';
	import type { PreviewTarget } from '../../core/preview.js';
	import type { FocusTarget } from '../../core/search-focus.js';
	import type { DraftResult, NewerDraft } from '../../core/revisions.js';
	import { hasPassage } from '../../core/text/passages.js';
	import type { DraftTarget } from '../../core/presence.js';
	import AdminPage from '../AdminPage.svelte';
	import { announceMerge } from '../conflicts/announce-merge.js';
	import ConflictDialog from '../conflicts/ConflictDialog.svelte';
	import { describeFieldConflicts, type DescribedConflict } from '../conflicts/describe-changes.js';
	import { DraftWatch } from '../presence/draft-watch.svelte.js';
	import NewerAlert from '../presence/NewerAlert.svelte';
	import PresenceBadge from '../presence/PresenceBadge.svelte';
	import { makeRoomSmoothly } from '../seo/make-room.svelte.js';
	import { SeoView } from '../seo/seo-view.svelte.js';
	import SeoPanel from '../seo/SeoPanel.svelte';
	import StatusBadge from '../StatusBadge.svelte';
	import Toolbar from '../Toolbar.svelte';
	import FieldValues from '../values/FieldValues.svelte';
	import EditorActions from './EditorActions.svelte';
	import FieldsForm from './FieldsForm.svelte';
	import FormPanel from './FormPanel.svelte';
	import ReadOnlyNote from './ReadOnlyNote.svelte';
	import {
		showMistakes,
		submitDraft,
		type DiscardOptions,
		type DraftForm
	} from './submit-draft.js';
	import UnsavedGuard from './UnsavedGuard.svelte';

	type Values = Record<string, unknown>;

	/** What the dialog to publish needs, besides what it publishes. */
	interface PublishOptions {
		revision: number;
		onnewer: (newer: NewerDraft<Values>) => void;
		onclose: () => void;
	}

	interface SaveForm {
		enhance: (callback: (form: DraftForm) => Promise<void>) => object;
		fields: {
			data: { as: (type: 'hidden', value: string) => object };
			revision: { as: (type: 'hidden', value: number) => object };
		};
		readonly result?: DraftResult<Values>;
		readonly pending: number;
	}

	interface Props {
		config: CmsConfig;
		target: DraftTarget;
		/** Loads the draft again, to get what someone else saved. */
		reload: () => Promise<{ revision: number; data: Values }>;
		title: string;
		back: { href: string; label: string };
		/** Names the form. */
		label: string;
		fields: Fields;
		/** As saved, so it may be older than the fields. */
		data: Values;
		/** Of the data. */
		revision: number;
		status: LayoutStatus;
		/** Left out if no page can show it. */
		preview?: PreviewTarget;
		save: SaveForm;
		/** Whether the role can change the draft. */
		canSave: boolean;
		/** Whether the role can change what is live. */
		canPublish: boolean;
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
		/** Left out if it isn't live, or can't be unpublished. */
		onunpublish?: () => void;
		/** Where visitors find it. Left out if it has no address. */
		livePath?: string;
		/** What search engines can find here. Left out if there is no such page, or no preview of it. */
		seo?: FocusTarget;
		/** Left out if there can't be another one. */
		onduplicate?: () => void;
		/** Buttons for what isn't part of the draft, such as Delete. */
		actions?: Snippet;
		/** Left out if there are no drafts. What is saved counts at once then, so it can't have mistakes. */
		publishDialog?: Snippet<[options: PublishOptions]>;
		/** Left out if there are no drafts. */
		discardDialog?: Snippet<[options: DiscardOptions<Values>]>;
	}

	/** Edits the fields of something with a draft: a layout, a shared block or an item. */
	let {
		config,
		target,
		reload,
		title,
		back,
		label,
		fields,
		data: savedData,
		revision: savedRevision,
		status: savedStatus,
		preview,
		save,
		canSave,
		canPublish,
		identity,
		intro,
		aside,
		empty,
		deleted = false,
		onunpublish,
		livePath,
		seo: seoTarget,
		onduplicate,
		actions: moreActions,
		publishDialog,
		discardDialog
	}: Props = $props();

	const uid = $props.id();
	const watch = untrack(() => new DraftWatch(target));

	// The content is loaded again after each save. What is being edited must survive that.
	let data = $state<Values>(untrack(() => readFields(fields, savedData)));
	const content = $derived(JSON.stringify(data));
	let saved = $state(untrack(() => content));
	const unsaved = $derived(content !== saved);
	/** What the content is based on. The server refuses to save it if there is a newer one. */
	let revision = $state(untrack(() => savedRevision));
	/** Goes up when values were replaced by others, as their inputs have to start again then. */
	let merges = $state(0);
	let conflict = $state.raw<{ newer: NewerDraft<Values>; conflicts: DescribedConflict[] }>();

	const issues = $derived(findFieldIssues(fields, data));
	/** Mistakes show after the first try to publish, not while someone is still typing. */
	let showIssues = $state(false);
	let formPane = $state<HTMLElement>();
	let publishing = $state(false);
	let discarding = $state(false);
	const seo = new SeoView();
	const seoOpen = $derived(seo.open && !!seoTarget && !!preview);
	makeRoomSmoothly(
		() => seoOpen,
		() => formPane
	);

	const saveForm = untrack(() => save).enhance(async (form) => {
		if (!publishDialog && (await findMistakes())) return;
		const sent = content;
		if (!(await submitDraft(form)) || !save.result) return;

		const { newer } = save.result;
		if (newer) return merge(newer);
		saved = sent;
		revision = save.result.revision;
		toast.success(publishDialog ? m.draft_saved() : m.saved());
	});

	async function loadNewer() {
		const { revision, data } = await reload();
		merge({ revision, content: data });
	}

	/** Shows what is saved now, without combining it with anything. */
	async function restore() {
		const newest = await reload();
		data = readFields(fields, newest.data);
		saved = content;
		revision = newest.revision;
		showIssues = false;
		merges += 1;
	}

	const parse = (values: string) => JSON.parse(values) as Values;

	/** Combines the content with what someone else saved, and asks about what both changed. */
	function merge(newer: NewerDraft<Values>, choices?: Choices) {
		const theirs = JSON.stringify(readFields(fields, newer.content));
		const { values, conflicts } = mergeRecords<unknown>(
			{ base: parse(saved), mine: parse(content), theirs: parse(theirs) },
			choices
		);
		if (conflicts.length) {
			conflict = { newer, conflicts: describeFieldConflicts(fields, conflicts) };
			return;
		}

		data = values;
		saved = theirs;
		revision = newer.revision;
		merges += 1;
		announceMerge(unsaved);
	}

	/** Shows the mistakes, if there are any. */
	async function findMistakes(): Promise<boolean> {
		showIssues = Object.keys(issues).length > 0;
		if (showIssues) {
			seo.uncoverForm();
			await showMistakes(() => formPane);
		}
		return showIssues;
	}

	async function askToPublish() {
		if (!(await findMistakes())) publishing = true;
	}
</script>

<UnsavedGuard unsaved={unsaved && !deleted} />

<!-- Sent with the Save button in the toolbar. -->
<form {...saveForm} id={uid} hidden>
	{@render identity()}
	<input {...save.fields.revision.as('hidden', revision)} />
	<input {...save.fields.data.as('hidden', content)} />
</form>

{#snippet actions()}
	<EditorActions
		form={canSave ? uid : undefined}
		saving={!!save.pending}
		{unsaved}
		publishable={savedStatus !== 'published' && savedStatus !== 'empty'}
		onpublish={publishDialog && canPublish ? askToPublish : undefined}
		ondiscard={canSave && discardDialog && savedStatus !== 'draft' && savedStatus !== 'empty'
			? () => (discarding = true)
			: undefined}
		onunpublish={canPublish ? onunpublish : undefined}
		{preview}
		{livePath}
		onseo={seo.allowed && seoTarget && preview ? seo.toggle : undefined}
		{seoOpen}
		onduplicate={canSave ? onduplicate : undefined}
		children={moreActions}
	/>
{/snippet}

{#snippet status()}
	<PresenceBadge others={watch.activity?.others ?? []} />
	<span role="status">
		{#if unsaved || publishDialog}
			<StatusBadge status={unsaved ? 'unsaved' : savedStatus} />
		{/if}
	</span>
{/snippet}

<AdminPage {title} {back} {status} fill>
	<Toolbar {actions} docked />
	{#if !canSave}<ReadOnlyNote />{/if}
	<NewerAlert
		activity={watch.activity}
		{revision}
		saving={!!save.pending || discarding}
		{unsaved}
		onload={loadNewer}
	/>

	<div
		class={[
			'grid grid-cols-1 gap-6',
			'cms-fill:min-h-0 cms-fill:flex-1 cms-fill:basis-0 cms-fill:grid-rows-[minmax(0,1fr)]',
			(aside || seoOpen) && 'lg:grid-cols-[minmax(0,1fr)_22rem]'
		]}
	>
		<div
			bind:this={formPane}
			class={['flex flex-col cms-fill:min-h-0', seoOpen && 'max-lg:hidden']}
		>
			<FormPanel {label}>
				{#if intro}<div class="mb-6 grid grid-cols-1 gap-6">{@render intro()}</div>{/if}
				{#if !Object.keys(fields).length}
					<p class="text-muted-foreground">{empty}</p>
				{:else if canSave}
					{#key merges}
						<FieldsForm {fields} bind:values={data} issues={showIssues ? issues : {}} />
					{/key}
				{:else}
					<FieldValues {fields} values={data} />
				{/if}
			</FormPanel>
		</div>
		{#if seoOpen && seoTarget && preview}
			<div class="flex flex-col cms-fill:min-h-0">
				<SeoPanel
					{config}
					target={seoTarget}
					{preview}
					{livePath}
					draft={savedData}
					{unsaved}
					passage={seo.passage?.text}
					onchoose={(passage: string) =>
						seo.show(passage, hasPassage(data, passage), () => formPane)}
					onclose={seo.close}
				/>
			</div>
		{:else if aside}
			<div class="flex flex-col cms-fill:min-h-0">{@render aside()}</div>
		{/if}
	</div>
</AdminPage>

{#if publishing}
	{@render publishDialog?.({ revision, onnewer: merge, onclose: () => (publishing = false) })}
{/if}

{#if discarding}
	{@render discardDialog?.({
		revision,
		onnewer: merge,
		ondiscard: restore,
		onclose: () => (discarding = false)
	})}
{/if}

{#if conflict}
	{const { newer, conflicts } = $derived(conflict)}
	<ConflictDialog
		{conflicts}
		onresolve={(choices: Choices) => merge(newer, choices)}
		onclose={() => (conflict = undefined)}
	/>
{/if}
