<script lang="ts">
	import { Button, Link } from '@fykyby/svelte-ui';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { m } from '../../paraglide/messages.js';
	import { getItemNoun } from '../../core/labels.js';
	import type { RelationField } from '../../core/fields.js';
	import { itemEditorPath } from '../../core/paths.js';
	import { getItemSummary } from '../../remote/admin-collections.remote.js';
	import ConfirmDialog from '../ConfirmDialog.svelte';
	import { getAccess } from '../access.js';
	import PickerField from '../editor/PickerField.svelte';
	import StatusBadge from '../StatusBadge.svelte';
	import { getEditedItem, getTakenFor } from './edited-item.js';
	import ItemPicker from './ItemPicker.svelte';

	interface Props {
		field: RelationField;
		label: string;
		/** Leaves out the text of the label. */
		hideLabel?: boolean;
		/** The item's id. Empty if none is chosen. */
		value: string;
		issues?: string[];
		/** The path of the field in `issues`. */
		path: string;
	}

	/** Chooses an item of a collection, and leads to it. Works like the field for a file. */
	let { field, label, hideLabel = false, value = $bindable(), issues, path }: Props = $props();

	const collection = $derived(field.collection);
	const access = getAccess();
	/** Without this, only what is chosen shows. */
	const canChoose = $derived(access.canUseItems(collection, 'view'));
	const noun = $derived(getItemNoun(collection));
	const item = $derived(value ? await getItemSummary(value) : undefined);
	const edited = getEditedItem();
	const takenFor = $derived(getTakenFor(field, path, edited));

	let dialog = $state.raw<'pick' | 'remove'>();
	const close = () => (dialog = undefined);
</script>

{#snippet buttons()}
	{#if canChoose}
		<Button.Root
			variant="ghost"
			size="sm"
			aria-invalid={issues?.length ? 'true' : undefined}
			aria-label={value ? m.edit_label({ label }) : m.choose_label({ label })}
			onclick={() => (dialog = 'pick')}
		>
			{#if value}
				<PencilIcon data-icon="inline-start" /> {m.edit()}
			{:else}
				<PlusIcon data-icon="inline-start" /> {m.choose_noun({ noun })}
			{/if}
		</Button.Root>
	{/if}
	{#if value}
		<Button.Root
			variant="ghost"
			size="sm"
			aria-label={m.remove_named({ label })}
			onclick={() => (dialog = 'remove')}
		>
			<TrashIcon data-icon="inline-start" />
			{m.remove()}
		</Button.Root>
	{/if}
{/snippet}

{#snippet chosen()}
	<div class="flex min-w-0 items-center gap-3 p-4 text-subhead">
		{#if item}
			<Link.Root
				href={itemEditorPath(collection.name, item.id)}
				variant="subtle"
				class="min-w-0 truncate"
			>
				{item.title}
			</Link.Root>
			<!-- Visitors don't see it until it is published itself. -->
			{#if item.status === 'draft' && !collection.private}<StatusBadge status={item.status} />{/if}
		{:else}
			<span class="text-muted-foreground">{m.this_item_was_deleted({ itemNoun: noun })}</span>
		{/if}
	</div>
{/snippet}

<PickerField {label} {hideLabel} {issues} {buttons} value={value ? chosen : undefined} />

{#if dialog === 'pick'}
	<ItemPicker
		{collection}
		{takenFor}
		current={value ? [value] : []}
		confirm
		onselect={([id = '']: string[]) => (value = id)}
		onclose={close}
	/>
{:else if dialog === 'remove'}
	<ConfirmDialog
		title={m.remove_the_item({ noun })}
		description={m.this_only_empties_the_field_item({ noun })}
		action={m.remove_item({ noun })}
		destructive
		onconfirm={() => (value = '')}
		onclose={close}
	/>
{/if}
