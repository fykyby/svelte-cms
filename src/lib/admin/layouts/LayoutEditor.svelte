<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import { findLayout, type CmsConfig } from '../../core/config.js';
	import type { LayoutDraft } from '../../core/layout-draft.js';
	import { LAYOUTS_PATH } from '../../core/paths.js';
	import {
		discardLayoutDraft,
		getLayoutDraft,
		saveLayout
	} from '../../remote/admin-layouts.remote.js';
	import { getAccess } from '../access.js';
	import ContentEditor from '../editor/ContentEditor.svelte';
	import DiscardDialog from '../editor/DiscardDialog.svelte';
	import PublishLayoutDialog from './PublishLayoutDialog.svelte';

	let { config, layout }: { config: CmsConfig; layout: LayoutDraft } = $props();

	async function reload() {
		await getLayoutDraft(layout.name).refresh();
		return getLayoutDraft(layout.name);
	}

	const access = getAccess();
	const uid = $props.id();
	const save = saveLayout.for(uid);
	const discard = discardLayoutDraft.for(uid);

	const fields = $derived(findLayout(config, layout.name)?.definition.fields ?? {});
</script>

<ContentEditor
	{config}
	target={{ kind: 'layout', id: layout.name }}
	{reload}
	title={m.layout_label_2({ label: layout.label })}
	back={{ href: LAYOUTS_PATH, label: m.back_to_layouts() }}
	label={layout.label}
	{fields}
	data={layout.data}
	revision={layout.revision}
	status={layout.status}
	preview={layout.preview}
	{save}
	canSave={access.can('layouts.edit')}
	canPublish={access.can('layouts.publish')}
	empty={m.this_layout_has_nothing_to_edit()}
>
	{#snippet identity()}
		<input {...save.fields.name.as('hidden', layout.name)} />
	{/snippet}
	{#snippet publishDialog(options)}
		<PublishLayoutDialog {layout} {...options} />
	{/snippet}
	{#snippet discardDialog(options)}
		<DiscardDialog name={layout.label} {discard} {...options}>
			<input {...discard.fields.name.as('hidden', layout.name)} />
		</DiscardDialog>
	{/snippet}
</ContentEditor>
