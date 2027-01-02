<script lang="ts">
	import { Alert, Button, Field, InputGroup } from '@fykyby/svelte-ui';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import type { ComponentProps } from 'svelte';
	import { goto } from '$app/navigation';
	import { page as route } from '$app/state';
	import { m } from '../../paraglide/messages.js';
	import { getItemNoun, getItemLabel, getLabel } from '../../core/labels.js';
	import type { ItemDraft } from '../../core/collections.js';
	import type { CmsConfig } from '../../core/config.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { readItemListQuery } from '../../core/item-lists.js';
	import { collectionPath } from '../../core/paths.js';
	import { findRelationSources } from '../../core/relations.js';
	import { getEditSlugLabel, SLUG_LABELS } from '../../core/slugs.js';
	import {
		discardItemDraft,
		getItemDraft,
		saveItem
	} from '../../remote/admin-collections.remote.js';
	import { getAccess } from '../access.js';
	import ContentEditor from '../editor/ContentEditor.svelte';
	import DiscardDialog from '../editor/DiscardDialog.svelte';
	import ToolbarButton from '../ToolbarButton.svelte';
	import DeleteItemDialog from './DeleteItemDialog.svelte';
	import DuplicateItemDialog from './DuplicateItemDialog.svelte';
	import { setEditedItem } from './edited-item.js';
	import ItemOrigin from './ItemOrigin.svelte';
	import MoveItemDialog from './MoveItemDialog.svelte';
	import PublishItemDialog from './PublishItemDialog.svelte';
	import RelatedPanel from './RelatedPanel.svelte';
	import UnpublishItemDialog from './UnpublishItemDialog.svelte';

	interface Props {
		config: CmsConfig;
		collection: CollectionDefinition;
		item: ItemDraft;
	}

	let { config, collection, item }: Props = $props();

	const access = getAccess();
	const canEdit = $derived(access.canUseItems(collection, 'edit'));
	const canPublish = $derived(access.canUseItems(collection, 'publish'));
	/** What can point to this item, as far as the role can see it. */
	const sources = $derived(
		findRelationSources(config, collection.name).filter((source) =>
			access.canUseItems(source.collection, 'view')
		)
	);

	setEditedItem({
		get id() {
			return item.id;
		},
		get collection() {
			return collection.name;
		}
	});

	async function reload() {
		await getItemDraft(item.id).refresh();
		return getItemDraft(item.id);
	}

	const uid = $props.id();
	const save = saveItem.for(uid);
	const discard = discardItemDraft.for(uid);

	const listPath = $derived(collectionPath(collection.name, readItemListQuery(route.url)));
	let dialog = $state<'duplicate' | 'move' | 'unpublish' | 'delete'>();
	const close = () => (dialog = undefined);
	let deleted = $state(false);

	function finishDelete(isDeleted: boolean) {
		close();
		if (!isDeleted) return;

		deleted = true;
		// The Back button shouldn't lead to an item that is gone.
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(listPath, { replaceState: true });
	}
</script>

{#snippet publishDialog(options: Omit<ComponentProps<typeof PublishItemDialog>, 'item'>)}
	<PublishItemDialog {item} {...options} />
{/snippet}

{#snippet related()}
	<RelatedPanel {item} {sources} />
{/snippet}

<ContentEditor
	{config}
	target={{ kind: 'item', id: item.id }}
	{reload}
	title="{getItemLabel(collection)}: {item.title}"
	back={{ href: listPath, label: m.back_to({ label: getLabel(collection) }) }}
	label={getItemLabel(collection)}
	fields={collection.fields}
	data={item.data}
	revision={item.revision}
	status={item.status}
	preview={collection.private ? undefined : item.preview}
	onunpublish={item.status === 'draft' ? undefined : () => (dialog = 'unpublish')}
	livePath={item.status === 'draft' ? undefined : (item.path ?? undefined)}
	seo={item.hasPage && !collection.private ? { kind: 'item', id: item.id } : undefined}
	onduplicate={() => (dialog = 'duplicate')}
	{save}
	canSave={canEdit}
	{canPublish}
	{deleted}
	aside={sources.length ? related : undefined}
	empty={m.this_collection_has_no_fields()}
	publishDialog={collection.private ? undefined : publishDialog}
>
	{#snippet intro()}
		{#if item.status !== 'draft' && !item.path && item.hasPage}
			<Alert.Root>
				<Alert.Title>
					{m.visitors_cant_open_this({ itemNoun: getItemNoun(collection) })}
				</Alert.Title>
				<Alert.Description>
					{m.its_address_has_the_slug_of_an()}
				</Alert.Description>
			</Alert.Root>
		{/if}
		{#if !collection.private}
			<!-- Changed in a dialog, as a new one works right away instead of waiting in the draft. -->
			<Field.Root>
				<Field.Label>{SLUG_LABELS[collection.slug]()}</Field.Label>
				<InputGroup.Root>
					<InputGroup.Input value={item.slug} readonly />
					<!-- A new one works at once, so it takes more than editing once the item is live. -->
					{#if canEdit && (canPublish || item.status === 'draft')}
						<Button.Root
							variant="ghost"
							size="sm"
							aria-label={getEditSlugLabel(collection)}
							onclick={() => (dialog = 'move')}
						>
							{m.edit()}
						</Button.Root>
					{/if}
				</InputGroup.Root>
				{#if item.path}<Field.Description>
						{m.address_label_2({ path: item.path })}
					</Field.Description>{/if}
			</Field.Root>
		{/if}
		<ItemOrigin {item} />
	{/snippet}
	{#snippet identity()}
		<input {...save.fields.id.as('hidden', item.id)} />
	{/snippet}
	{#snippet actions()}
		{#if access.canUseItems(collection, 'delete')}
			<ToolbarButton label={m.delete_()} Icon={TrashIcon} onclick={() => (dialog = 'delete')} />
		{/if}
	{/snippet}
	{#snippet discardDialog(options)}
		<DiscardDialog name={item.title} {discard} {...options}>
			<input {...discard.fields.id.as('hidden', item.id)} />
		</DiscardDialog>
	{/snippet}
</ContentEditor>

{#if dialog === 'duplicate'}
	<DuplicateItemDialog {collection} {item} list={readItemListQuery(route.url)} onclose={close} />
{:else if dialog === 'move'}
	<MoveItemDialog {collection} {item} onclose={close} />
{:else if dialog === 'unpublish'}
	<UnpublishItemDialog {item} onclose={close} />
{:else if dialog === 'delete'}
	<DeleteItemDialog {item} onclose={finishDelete} />
{/if}
