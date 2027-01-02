<script lang="ts">
	import { Button, DragDrop, Link } from '@fykyby/svelte-ui';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { m } from '../../paraglide/messages.js';
	import { getItemNoun, getItemsNoun, getItemLabel } from '../../core/labels.js';
	import type { RelationsField } from '../../core/fields.js';
	import { itemEditorPath } from '../../core/paths.js';
	import { getItemSummary } from '../../remote/admin-collections.remote.js';
	import { getAccess } from '../access.js';
	import PickerField from '../editor/PickerField.svelte';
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
	const access = getAccess();
	/** Without this, only what is chosen shows. */
	const canChoose = $derived(access.canUseItems(collection, 'view'));
	const noun = $derived(getItemNoun(collection));
	/** By id, as their order is another one while one is dragged. */
	const items = $derived(
		new Map(await Promise.all(value.map(async (id) => [id, await getItemSummary(id)] as const)))
	);
	const edited = getEditedItem();
	const takenFor = $derived(getTakenFor(field, path, edited));

	let choosing = $state(false);
	let open = $state(true);

	const nameOf = (id: string) =>
		items.get(id)?.title ?? `${getItemLabel(collection)} ${value.indexOf(id) + 1}`;
</script>

{#snippet buttons()}
	{#if canChoose}
		<Button.Root
			variant="ghost"
			size="sm"
			aria-invalid={issues?.length ? 'true' : undefined}
			aria-label={m.choose_label({ label })}
			onclick={() => (choosing = true)}
		>
			<PlusIcon data-icon="inline-start" />
			{m.choose_noun({ noun: getItemsNoun(collection) })}
		</Button.Root>
	{/if}
{/snippet}

{#snippet chosen()}
	<!-- Six and a half items, so that it shows when there are more. -->
	<DragDrop.Root class="relative max-h-66 overflow-y-auto">
		<DragDrop.List
			bind:items={value}
			getLabel={nameOf}
			class="gap-0 p-1"
			itemClass="flex h-10 items-center gap-1 rounded-item text-subhead data-lifted:bg-popover data-lifted:shadow-md"
		>
			{#snippet item(id: string)}
				{const item = $derived(items.get(id))}
				<DragDrop.Handle />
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
						{#if item.status === 'draft' && !collection.private}<StatusBadge
								status={item.status}
							/>{/if}
					{:else}
						<span class="text-muted-foreground">{m.this_item_was_deleted({ itemNoun: noun })}</span>
					{/if}
				</div>
				<Button.Root
					variant="ghost"
					size="icon-sm"
					aria-label={m.remove_named({ label: nameOf(id) })}
					class="mr-1"
					onclick={() => (value = value.filter((other) => other !== id))}
				>
					<TrashIcon />
				</Button.Root>
			{/snippet}
		</DragDrop.List>
	</DragDrop.Root>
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
