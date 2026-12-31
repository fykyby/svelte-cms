<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { createItemSchema } from '../../core/collections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { findTitleField } from '../../core/items.js';
	import { toLabel } from '../../core/labels.js';
	import type { ItemListQuery } from '../../core/item-lists.js';
	import { itemEditorPath } from '../../core/paths.js';
	import { createSlugId, toSlug } from '../../core/slugs.js';
	import { createItem } from '../../remote/admin-collections.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';
	import SlugField from './SlugField.svelte';

	type InputEvent = Event & { currentTarget: HTMLInputElement };

	interface Props {
		collection: CollectionDefinition;
		/** What the list shows, for the way back. */
		list: ItemListQuery;
		onclose: () => void;
	}

	let { collection, list, onclose }: Props = $props();

	let open = $state(true);
	/** The id of the new item. */
	let created: string | undefined;

	const titleField = $derived(findTitleField(collection.fields));
	const noun = $derived(collection.itemLabel.toLowerCase());

	const uid = $props.id();
	const create = createItem.for(uid);

	const generated = untrack(() => (collection.slug === 'id' ? createSlugId() : ''));
	/** The slug follows the title until someone types their own. An ID has nothing to do with it. */
	let ownSlug = generated !== '';

	const form = create.preflight(createItemSchema).enhance(async (form) => {
		if (!(await form.submit().updates()) || !create.result) return;
		toast.success(`${collection.itemLabel} created`);
		created = create.result.id;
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
			<Dialog.Title>New {collection.itemLabel}</Dialog.Title>
			<Dialog.Description>
				{collection.private
					? 'Visitors can never see it.'
					: "Visitors can't see it until you publish it."}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={create.fields.issues()} />
			<input {...create.fields.collection.as('hidden', collection.name)} />
			{#if titleField}
				<FormField
					label={collection.fields[titleField]?.label ?? toLabel(titleField)}
					{...create.fields.title.as('text')}
					oninput={({ currentTarget }: InputEvent) => {
						if (!ownSlug) create.fields.slug.set(toSlug(currentTarget.value));
					}}
					issues={create.fields.title.issues()}
				/>
			{/if}
			{#if collection.private}
				<input {...create.fields.slug.as('hidden', generated)} />
			{:else}
				<SlugField
					{collection}
					description={collection.slug === 'id'
						? 'The last part of its address. You can also type your own.'
						: `The last part of its address, such as my-first-${toSlug(noun) || 'item'}.`}
					{...create.fields.slug.as('text', generated)}
					oninput={({ currentTarget }: InputEvent) => {
						ownSlug = collection.slug === 'id' || currentTarget.value !== '';
					}}
					ongenerate={(id: string) => create.fields.slug.set(id)}
					issues={create.fields.slug.issues()}
				/>
			{/if}
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!create.pending}>Create {noun}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
