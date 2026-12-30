<script lang="ts">
	import { Button, Link } from '@fykyby/svelte-ui';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import type { RelationsField } from '../../core/fields.js';
	import { itemEditorPath } from '../../core/paths.js';
	import { getItemSummary } from '../../remote/admin-collections.remote.js';
	import PickerField from '../editor/PickerField.svelte';
	import DragHandle from '../sortable/DragHandle.svelte';
	import { moveItem } from '../sortable/order.js';
	import { Sortable } from '../sortable/sortable.svelte.js';
	import StatusBadge from '../StatusBadge.svelte';
	import { getEditedItem, getTakenFor } from './edited-item.js';
	import ItemPicker from './ItemPicker.svelte';

	interface Props {
		field: RelationsField;
		label: string;
		/** The ids of the items. */
		value: string[];
		issues?: string[];
		/** The path of the field in `issues`. */
		path: string;
	}

	/** Chooses any number of items of a collection, in any order. */
	let { field, label, value = $bindable(), issues, path }: Props = $props();

	const collection = $derived(field.collection);
	const noun = $derived(collection.itemLabel.toLowerCase());
	const items = $derived(await Promise.all(value.map((id) => getItemSummary(id))));
	const edited = getEditedItem();
	const takenFor = $derived(getTakenFor(field, path, edited));

	const sortable = new Sortable((from, to) => moveItem(value, from, to));
	let choosing = $state(false);
	let open = $state(true);
</script>

{#snippet buttons()}
	<Button.Root
		variant="ghost"
		size="sm"
		aria-invalid={issues?.length ? 'true' : undefined}
		aria-label="Choose {label}"
		onclick={() => (choosing = true)}
	>
		<PlusIcon data-icon="inline-start" /> Choose {collection.label.toLowerCase()}
	</Button.Root>
{/snippet}

{#snippet chosen()}
	<!-- Six and a half items, so that it shows when there are more. It scrolls around the list, not in
	     it: dragging needs the list itself to move. -->
	<div class="relative max-h-66 overflow-y-auto">
		<ol class="grid grid-cols-1 p-1">
			{#each value as id, index (id)}
				{const item = $derived(items[index])}
				{const name = $derived(item?.title ?? `${collection.itemLabel} ${index + 1}`)}
				<li
					data-sortable-item
					style={sortable.style(index)}
					class={[
						'flex h-10 items-center gap-1 rounded-item text-subhead',
						sortable.isDragged(index) && 'bg-popover shadow-md'
					]}
				>
					<DragHandle {sortable} {index} label={name} count={value.length} />
					<div class="flex min-w-0 flex-1 items-center gap-3">
						{#if item}
							<Link.Root
								href={itemEditorPath(collection.name, id)}
								variant="subtle"
								class="min-w-0 truncate"
							>
								{item.title}
							</Link.Root>
							<!-- Visitors don't see it until it is published itself. -->
							{#if item.status === 'draft'}<StatusBadge status={item.status} />{/if}
						{:else}
							<span class="text-muted-foreground">This {noun} was deleted.</span>
						{/if}
					</div>
					<Button.Root
						variant="ghost"
						size="icon-sm"
						aria-label="Remove {name}"
						class="mr-1"
						onclick={() => (value = value.filter((other) => other !== id))}
					>
						<TrashIcon />
					</Button.Root>
				</li>
			{/each}
		</ol>
	</div>
{/snippet}

<PickerField
	{label}
	count={value.length}
	bind:open
	{issues}
	{buttons}
	value={value.length ? chosen : undefined}
/>

{#if choosing}
	<ItemPicker
		{collection}
		{takenFor}
		multiple
		current={value}
		onselect={(ids: string[]) => {
			value = ids;
			open = true;
		}}
		onclose={() => (choosing = false)}
	/>
{/if}
