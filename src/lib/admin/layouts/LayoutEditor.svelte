<script lang="ts">
	import { findLayout, type CmsConfig } from '../../core/config.js';
	import type { LayoutDraft } from '../../core/layout-draft.js';
	import { LAYOUTS_PATH } from '../../core/paths.js';
	import { saveLayout } from '../../remote/admin-layouts.remote.js';
	import ContentEditor from '../editor/ContentEditor.svelte';
	import PublishLayoutDialog from './PublishLayoutDialog.svelte';

	let { config, layout }: { config: CmsConfig; layout: LayoutDraft } = $props();

	const uid = $props.id();
	const save = saveLayout.for(uid);

	const fields = $derived(findLayout(config, layout.name)?.definition.fields ?? {});
</script>

<ContentEditor
	title="Layout: {layout.label}"
	back={{ href: LAYOUTS_PATH, label: 'Back to layouts' }}
	label={layout.label}
	{fields}
	data={layout.data}
	status={layout.status}
	preview={layout.preview}
	{save}
	empty="This layout has nothing to edit."
>
	{#snippet identity()}
		<input {...save.fields.name.as('hidden', layout.name)} />
	{/snippet}
	{#snippet publishDialog(onclose)}
		<PublishLayoutDialog {layout} {onclose} />
	{/snippet}
</ContentEditor>
