<script lang="ts">
	import { Alert, Button, Field, InputGroup } from '@fykyby/svelte-ui';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import type { ComponentProps } from 'svelte';
	import { goto } from '$app/navigation';
	import { page as route } from '$app/state';
	import type { ItemDraft } from '../../core/collections.js';
	import type { CmsConfig } from '../../core/config.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { readItemListQuery } from '../../core/item-lists.js';
	import { collectionPath } from '../../core/paths.js';
	import { findRelationSources } from '../../core/relations.js';
	import { getChangeSlugLabel, SLUG_LABELS } from '../../core/slugs.js';
	import { getItemDraft, saveItem } from '../../remote/admin-collections.remote.js';
	import ContentEditor from '../editor/ContentEditor.svelte';
	import FormPanel from '../editor/FormPanel.svelte';
	import ToolbarButton from '../ToolbarButton.svelte';
	import DeleteItemDialog from './DeleteItemDialog.svelte';
	import DuplicateItemDialog from './DuplicateItemDialog.svelte';
	import { setEditedItem } from './edited-item.js';
	import MoveItemDialog from './MoveItemDialog.svelte';
	import PublishItemDialog from './PublishItemDialog.svelte';
	import RelatedItems from './RelatedItems.svelte';
	import UnpublishItemDialog from './UnpublishItemDialog.svelte';

	interface Props {
		config: CmsConfig;
		collection: CollectionDefinition;
		item: ItemDraft;
	}

	let { config, collection, item }: Props = $props();

	/** What can point to this item. */
	const sources = $derived(findRelationSources(config, collection.name));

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

	/** Who added the item, if the app's code says so, and when. */
	const origin = $derived(
		`Added on ${item.createdAt.toLocaleString()}` +
			(item.owner ? ` by ${item.owner.name} (${item.owner.email})` : '')
	);

	const uid = $props.id();
	const save = saveItem.for(uid);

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
	<FormPanel label="Related items">
		<div class="grid grid-cols-1 gap-8">
			{#each sources as source (source.collection.name + source.path)}
				<RelatedItems {item} {source} />
			{/each}
		</div>
	</FormPanel>
{/snippet}

<ContentEditor
	{config}
	target={{ kind: 'item', id: item.id }}
	{reload}
	title="{collection.itemLabel}: {item.title}"
	back={{ href: listPath, label: `Back to ${collection.label}` }}
	label={collection.itemLabel}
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
	{deleted}
	aside={sources.length ? related : undefined}
	empty="This collection has no fields."
	publishDialog={collection.private ? undefined : publishDialog}
>
	{#snippet intro()}
		{#if item.status !== 'draft' && !item.path && item.hasPage}
			<Alert.Root>
				<Alert.Title>Visitors can't open this {collection.itemLabel.toLowerCase()}</Alert.Title>
				<Alert.Description>
					Its address has the slug of an item that it points to, which isn't live.
				</Alert.Description>
			</Alert.Root>
		{/if}
		{#if collection.private || item.owner}
			<p class="text-subhead text-muted-foreground">{origin}</p>
		{/if}
		{#if !collection.private}
			<!-- Changed in a dialog, as a new one works right away instead of waiting in the draft. -->
			<Field.Root>
				<Field.Label>{SLUG_LABELS[collection.slug]}</Field.Label>
				<InputGroup.Root>
					<InputGroup.Input value={item.slug} readonly />
					<Button.Root
						variant="ghost"
						size="sm"
						aria-label={getChangeSlugLabel(collection)}
						onclick={() => (dialog = 'move')}
					>
						Change
					</Button.Root>
				</InputGroup.Root>
				{#if item.path}<Field.Description>Address: {item.path}</Field.Description>{/if}
			</Field.Root>
		{/if}
	{/snippet}
	{#snippet identity()}
		<input {...save.fields.id.as('hidden', item.id)} />
	{/snippet}
	{#snippet actions()}
		<ToolbarButton label="Delete" Icon={TrashIcon} onclick={() => (dialog = 'delete')} />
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
