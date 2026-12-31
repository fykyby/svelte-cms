<script lang="ts">
	import { Button, Link } from '@fykyby/svelte-ui';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import ReplaceIcon from '@lucide/svelte/icons/replace';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import type { RelationField } from '../../core/fields.js';
	import { itemEditorPath } from '../../core/paths.js';
	import { getItemSummary } from '../../remote/admin-collections.remote.js';
	import ConfirmDialog from '../ConfirmDialog.svelte';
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
	const noun = $derived(collection.itemLabel.toLowerCase());
	const item = $derived(value ? await getItemSummary(value) : undefined);
	const edited = getEditedItem();
	const takenFor = $derived(getTakenFor(field, path, edited));

	let dialog = $state.raw<'pick' | 'remove'>();
	const close = () => (dialog = undefined);
</script>

{#snippet buttons()}
	<Button.Root
		variant="ghost"
		size="sm"
		aria-invalid={issues?.length ? 'true' : undefined}
		aria-label={value ? `Change ${label}` : `Choose ${label}`}
		onclick={() => (dialog = 'pick')}
	>
		{#if value}
			<ReplaceIcon data-icon="inline-start" /> Change
		{:else}
			<PlusIcon data-icon="inline-start" /> Choose {noun}
		{/if}
	</Button.Root>
	{#if value}
		<Button.Root
			variant="ghost"
			size="sm"
			aria-label="Remove {label}"
			onclick={() => (dialog = 'remove')}
		>
			<TrashIcon data-icon="inline-start" /> Remove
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
			<span class="text-muted-foreground">This {noun} was deleted.</span>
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
		title="Remove the {noun}?"
		description="This only empties the field. The {noun} itself doesn't change."
		action="Remove {noun}"
		destructive
		onconfirm={() => (value = '')}
		onclose={close}
	/>
{/if}
