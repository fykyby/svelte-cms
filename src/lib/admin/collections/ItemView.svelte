<script lang="ts">
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { goto } from '$app/navigation';
	import { page as route } from '$app/state';
	import { m } from '../../paraglide/messages.js';
	import { getItemLabel, getLabel } from '../../core/labels.js';
	import type { ItemDraft } from '../../core/collections.js';
	import type { CmsConfig } from '../../core/config.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { readFields } from '../../core/fields.js';
	import { readItemListQuery } from '../../core/item-lists.js';
	import { collectionPath } from '../../core/paths.js';
	import { findRelationSources } from '../../core/relations.js';
	import { getAccess } from '../access.js';
	import AdminPage from '../AdminPage.svelte';
	import FormPanel from '../editor/FormPanel.svelte';
	import Toolbar from '../Toolbar.svelte';
	import ToolbarButton from '../ToolbarButton.svelte';
	import FieldValues from '../values/FieldValues.svelte';
	import DeleteItemDialog from './DeleteItemDialog.svelte';
	import ItemOrigin from './ItemOrigin.svelte';
	import RelatedPanel from './RelatedPanel.svelte';

	interface Props {
		config: CmsConfig;
		collection: CollectionDefinition;
		item: ItemDraft;
	}

	/** An item of a collection that is read-only. It takes the place of the editor. */
	let { config, collection, item }: Props = $props();

	const access = getAccess();
	const sources = $derived(
		findRelationSources(config, collection.name).filter((source) =>
			access.canUseItems(source.collection, 'view')
		)
	);
	const listPath = $derived(collectionPath(collection.name, readItemListQuery(route.url)));
	let deleting = $state(false);

	function finishDelete(isDeleted: boolean) {
		deleting = false;
		// The Back button shouldn't lead to an item that is gone.
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		if (isDeleted) void goto(listPath, { replaceState: true });
	}
</script>

{#snippet actions()}
	{#if access.canUseItems(collection, 'delete')}
		<ToolbarButton label={m.delete_()} Icon={TrashIcon} onclick={() => (deleting = true)} />
	{/if}
{/snippet}

<AdminPage
	title="{getItemLabel(collection)}: {item.title}"
	back={{ href: listPath, label: m.back_to({ label: getLabel(collection) }) }}
	fill
>
	<Toolbar {actions} docked />
	<div
		class={[
			'grid grid-cols-1 gap-6',
			'cms-fill:min-h-0 cms-fill:flex-1 cms-fill:basis-0 cms-fill:grid-rows-[minmax(0,1fr)]',
			sources.length && 'lg:grid-cols-[minmax(0,1fr)_22rem]'
		]}
	>
		<div class="flex flex-col cms-fill:min-h-0">
			<FormPanel label={getItemLabel(collection)}>
				<div class="mb-6"><ItemOrigin {item} /></div>
				<FieldValues fields={collection.fields} values={readFields(collection.fields, item.data)} />
			</FormPanel>
		</div>
		{#if sources.length}
			<div class="flex flex-col cms-fill:min-h-0"><RelatedPanel {item} {sources} /></div>
		{/if}
	</div>
</AdminPage>

{#if deleting}
	<DeleteItemDialog {item} onclose={finishDelete} />
{/if}
