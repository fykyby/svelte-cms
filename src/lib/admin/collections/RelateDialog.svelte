<script lang="ts">
	import { Button, Dialog, Field, Switch, toast } from '@fykyby/svelte-ui';
	import { SvelteMap } from 'svelte/reactivity';
	import type { ItemRow, ItemSummary } from '../../core/collections.js';
	import type { RelatedTitle } from '../../core/item-lists.js';
	import type { RelationSource } from '../../core/relations.js';
	import { listItems, relateItems } from '../../remote/admin-collections.remote.js';
	import { getAccess } from '../access.js';
	import FormAlerts from '../FormAlerts.svelte';
	import ItemChooser from './ItemChooser.svelte';

	interface Props {
		/** The item that the others point to. */
		item: ItemSummary;
		/** The relation they do it with. */
		source: RelationSource;
		/** The ids of the first ones that point to it now. With a `unique` relation, that is all. */
		holders: string[];
		onclose: () => void;
	}

	/** Chooses many items at once that point to one, such as the posts of a category. */
	let { item, source, holders, onclose }: Props = $props();

	const access = getAccess();
	let open = $state(true);
	let live = $state(false);
	/** What differs from now, by the id of the item. */
	const changes = new SvelteMap<string, boolean>();

	const { collection, path, field } = $derived(source);
	const noun = $derived(collection.itemLabel.toLowerCase());
	const plural = $derived(collection.label.toLowerCase());

	const getOthers = ({ values }: ItemRow) =>
		(values[path] as RelatedTitle[]).filter(({ id }) => id !== item.id);
	const isRelated = ({ values }: ItemRow) =>
		(values[path] as RelatedTitle[]).some(({ id }) => id === item.id);
	const isChosen = (row: ItemRow) => changes.get(row.id) ?? isRelated(row);
	/** It would be left without what it needs. */
	const isStuck = (row: ItemRow) =>
		field.required && isRelated(row) && !getOthers(row).length && !changes.has(row.id);

	function choose(rows: ItemRow[], chosen: boolean) {
		if (field.unique && chosen) {
			// Another one takes the place of the one that has it now.
			changes.clear();
			for (const id of holders) changes.set(id, false);
		}
		for (const row of rows) {
			if (chosen === isRelated(row)) changes.delete(row.id);
			else changes.set(row.id, chosen);
		}
	}

	const pick = (chosen: boolean) =>
		[...changes].filter(([, to]) => to === chosen).map(([id]) => id);
	const added = $derived(pick(true));
	const removed = $derived(pick(false));

	const uid = $props.id();
	const relate = relateItems.for(uid);

	const form = relate.enhance(async (form) => {
		const count = changes.size;
		if (!(await form.submit().updates(listItems)) || !relate.result) return;
		toast.success(
			`${count} ${count === 1 ? noun : plural} changed`,
			live || collection.private
				? undefined
				: { description: 'Visitors see it once they are published.' }
		);
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>
				Choose {field.unique ? `a ${collection.itemLabel}` : collection.label}
			</Dialog.Title>
			<Dialog.Description>
				{#if field.unique}
					Only one {noun} can have “{item.title}”.
				{:else}
					The ones that are checked have “{item.title}”.
				{/if}
			</Dialog.Description>
		</Dialog.Header>
		<ItemChooser
			{collection}
			multiple
			selectAll={!field.unique}
			columns={[path]}
			exclude={item.id}
			first={holders.length ? { path, id: item.id } : undefined}
			{isChosen}
			isDisabled={isStuck}
			describe={(row: ItemRow) =>
				getOthers(row)
					.map(({ title }) => title)
					.join(', ')}
			onchoose={choose}
		/>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={relate.fields.allIssues()} />
			<input {...relate.fields.id.as('hidden', item.id)} />
			<input {...relate.fields.collection.as('hidden', collection.name)} />
			<input {...relate.fields.path.as('hidden', path)} />
			<input
				{...relate.fields.changes.as(
					'hidden',
					JSON.stringify({ add: added, remove: removed, live })
				)}
			/>
			{#if !collection.private && access.canUseItems(collection, 'publish')}
				<Field.Root>
					<div class="flex items-center gap-3">
						<Switch.Root bind:checked={live} />
						<Field.Label>Also change what visitors see now</Field.Label>
					</div>
					<Field.Description>
						Other unpublished changes stay in the drafts. If this is off, publish each {noun} later.
					</Field.Description>
				</Field.Root>
			{/if}
			<Dialog.Footer>
				<p class="mr-auto self-center text-subhead text-muted-foreground" role="status">
					{added.length} to add, {removed.length} to remove
				</p>
				<Button.Root type="submit" disabled={!changes.size} loading={!!relate.pending}>
					Save
				</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
