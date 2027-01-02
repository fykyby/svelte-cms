<script lang="ts">
	import { DropdownMenu } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { getItemNoun } from '../../core/labels.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { isId } from '../../core/fields.js';
	import { getItemSummary } from '../../remote/admin-collections.remote.js';
	import FilterMenu from '../FilterMenu.svelte';
	import ItemPicker from './ItemPicker.svelte';

	interface Props {
		label: string;
		/** The one to choose from. */
		collection: CollectionDefinition;
		/** The value for items whose relation is empty. Undefined if they can't be found. */
		none: string | undefined;
		value: string | undefined;
		onchange: (value: string | undefined) => void;
	}

	/** Filters by an item of another collection, of which there can be too many for a menu. */
	let { label, collection, none, value, onchange }: Props = $props();

	const noun = $derived(getItemNoun(collection));
	const item = $derived(isId(value) ? await getItemSummary(value) : undefined);
	const options = $derived([
		...(none === undefined ? [] : [{ value: none, label: m.no_item({ noun }) }]),
		...(isId(value) ? [{ value, label: item?.title ?? m.deleted_item({ noun }) }] : [])
	]);

	let choosing = $state(false);
</script>

<FilterMenu {label} {value} {options} {onchange}>
	<DropdownMenu.Separator />
	<DropdownMenu.Item onSelect={() => (choosing = true)}>
		{m.choose_an_item_more({ noun })}
	</DropdownMenu.Item>
</FilterMenu>

{#if choosing}
	<ItemPicker
		{collection}
		current={isId(value) ? [value] : []}
		onselect={([id]: string[]) => onchange(id)}
		onclose={() => (choosing = false)}
	/>
{/if}
