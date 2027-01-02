<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { m } from '../../paraglide/messages.js';
	import { getItemNoun, getItemLabel, getFieldLabel } from '../../core/labels.js';
	import { duplicateItemSchema, type ItemSummary } from '../../core/collections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import type { ItemListQuery } from '../../core/item-lists.js';
	import { findTitleField } from '../../core/items.js';
	import { itemEditorPath } from '../../core/paths.js';
	import { findRelations, getRelationLabel } from '../../core/relations.js';
	import { createSlugId, toSlug } from '../../core/slugs.js';
	import { duplicateItem } from '../../remote/admin-collections.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';
	import SlugField from './SlugField.svelte';

	type InputEvent = Event & { currentTarget: HTMLInputElement };

	interface Props {
		collection: CollectionDefinition;
		/** The one to copy. */
		item: ItemSummary;
		/** What the list shows, for the way back. */
		list: ItemListQuery;
		onclose: () => void;
	}

	let { collection, item, list, onclose }: Props = $props();

	let open = $state(true);
	/** The id of the new item. */
	let created: string | undefined;

	const titleField = $derived(findTitleField(collection.fields));
	const noun = $derived(getItemNoun(collection));
	/** What the copy doesn't get, as only one item can have it. */
	const omitted = $derived(
		findRelations(collection.fields)
			.filter(({ field }) => field.unique)
			.map(({ path, field }) => getRelationLabel(path, field))
	);

	const uid = $props.id();
	const duplicate = duplicateItem.for(uid);

	const slug = untrack(() => (collection.slug === 'id' ? createSlugId() : `${item.slug}-copy`));
	/** The slug follows the title once that changes, until someone types their own. */
	let ownSlug = untrack(() => collection.slug === 'id');

	const form = duplicate.preflight(duplicateItemSchema).enhance(async (form) => {
		if (!(await form.submit().updates()) || !duplicate.result) return;
		toast.success(m.duplicated({ itemLabel: getItemLabel(collection) }));
		created = duplicate.result.id;
		open = false;
	});

	function finish() {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		if (created) void goto(itemEditorPath(collection.name, created, list));
		else onclose();
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && finish()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{m.duplicate_label_2({ title: item.title })}</Dialog.Title>
			<Dialog.Description>
				{#if collection.private}
					{m.the_new_gets_a_copy_of_what({ noun })}
				{:else}
					{m.the_new_gets_a_copy_of_the({ noun })}
				{/if}
				{#if omitted.length}
					{m.not_copied_as_each_can_only_be({ names: omitted.join(', ') })}
				{/if}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={duplicate.fields.issues()} />
			<input {...duplicate.fields.id.as('hidden', item.id)} />
			{#if titleField}
				<FormField
					label={getFieldLabel(titleField, collection.fields[titleField])}
					{...duplicate.fields.title.as('text', m.copy({ title: item.title }))}
					oninput={({ currentTarget }: InputEvent) => {
						if (!ownSlug) duplicate.fields.slug.set(toSlug(currentTarget.value));
					}}
					issues={duplicate.fields.title.issues()}
				/>
			{/if}
			{#if collection.private}
				<input {...duplicate.fields.slug.as('hidden', slug)} />
			{:else}
				<SlugField
					{collection}
					description={m.the_last_part_of_its_address()}
					{...duplicate.fields.slug.as('text', slug)}
					oninput={({ currentTarget }: InputEvent) => {
						ownSlug = collection.slug === 'id' || currentTarget.value !== '';
					}}
					ongenerate={(id: string) => duplicate.fields.slug.set(id)}
					issues={duplicate.fields.slug.issues()}
				/>
			{/if}
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!duplicate.pending}>
					{m.duplicate_label_3({ noun })}
				</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
