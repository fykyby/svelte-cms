<script lang="ts">
	import { Button, Dialog } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { m } from '../../paraglide/messages.js';
	import { getItemNoun, getItemLabel, getLabel } from '../../core/labels.js';
	import type { ItemRow, ListItemsQuery } from '../../core/collections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import ConfirmDialog from '../ConfirmDialog.svelte';
	import { getEditedItem } from './edited-item.js';
	import ItemChooser from './ItemChooser.svelte';

	interface Props {
		collection: CollectionDefinition;
		/** The ids of the items that are chosen now. */
		current: string[];
		/** Lets any number be chosen. */
		multiple?: boolean;
		/** Asks before another item takes the place of the one that is chosen. */
		confirm?: boolean;
		takenFor?: ListItemsQuery['takenFor'];
		/** Those that were chosen before keep their order, and new ones come after them. */
		onselect: (ids: string[]) => void;
		onclose: () => void;
	}

	/** Chooses items for a field. Nothing is saved yet. */
	let {
		collection,
		current,
		multiple = false,
		confirm = false,
		takenFor,
		onselect,
		onclose
	}: Props = $props();

	let open = $state(true);
	const noun = $derived(getItemNoun(collection));
	const edited = getEditedItem();
	const chosen = new SvelteSet<string>(untrack(() => current));
	const first = untrack(() =>
		multiple && current.length ? { ids: current.slice(0, 1000) } : undefined
	);
	/** Waits for an answer. */
	let waiting = $state.raw<ItemRow>();

	const isTaken = ({ takenBy }: ItemRow) => takenBy !== undefined && takenBy.id !== edited?.id;

	function choose(items: ItemRow[], isChosen: boolean) {
		const [item] = items;
		if (multiple) {
			for (const { id } of items) {
				if (isChosen) chosen.add(id);
				else chosen.delete(id);
			}
		} else if (item && confirm && current.length && !current.includes(item.id)) {
			waiting = item;
		} else if (item) {
			use([item.id]);
		}
	}

	function use(ids: string[]) {
		open = false;
		onselect(ids);
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>
				{multiple
					? m.choose_items_title({ label: getLabel(collection) })
					: m.choose_an_item_title({ itemLabel: getItemLabel(collection) })}
			</Dialog.Title>
			<Dialog.Description>
				{multiple ? m.you_can_choose_any_number_of_them() : m.click_the_one_to_use()}
			</Dialog.Description>
		</Dialog.Header>
		<ItemChooser
			{collection}
			{multiple}
			{takenFor}
			{first}
			exclude={edited?.id}
			isChosen={({ id }: ItemRow) => chosen.has(id)}
			isDisabled={isTaken}
			describe={(item: ItemRow) =>
				isTaken(item) ? m.already_used_by({ title: item.takenBy?.title ?? '' }) : undefined}
			onchoose={choose}
		/>
		{#if multiple}
			<Dialog.Footer>
				<Button.Root onclick={() => use([...chosen])}>
					{m.use_chosen({ size: chosen.size })}
				</Button.Root>
			</Dialog.Footer>
		{/if}
	</Dialog.Content>
</Dialog.Root>

{#if waiting}
	<ConfirmDialog
		title={m.change_the_item({ noun })}
		description={m.will_be_used_here_instead_once_you({ title: waiting.title })}
		action={m.change_item({ noun })}
		onconfirm={() => waiting && use([waiting.id])}
		onclose={() => (waiting = undefined)}
	/>
{/if}
