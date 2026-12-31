<script lang="ts">
	import { Button, Dialog } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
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
	const noun = $derived(collection.itemLabel.toLowerCase());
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
				Choose {multiple ? collection.label : `a ${collection.itemLabel}`}
			</Dialog.Title>
			<Dialog.Description>
				{multiple ? 'You can choose any number of them.' : 'Click the one to use.'}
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
				isTaken(item) ? `Already used by “${item.takenBy?.title}”` : undefined}
			onchoose={choose}
		/>
		{#if multiple}
			<Dialog.Footer>
				<Button.Root onclick={() => use([...chosen])}>Use {chosen.size} chosen</Button.Root>
			</Dialog.Footer>
		{/if}
	</Dialog.Content>
</Dialog.Root>

{#if waiting}
	<ConfirmDialog
		title="Change the {noun}?"
		description="“{waiting.title}” will be used here instead once you save."
		action="Change {noun}"
		onconfirm={() => waiting && use([waiting.id])}
		onclose={() => (waiting = undefined)}
	/>
{/if}
