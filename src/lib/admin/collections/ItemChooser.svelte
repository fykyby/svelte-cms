<script lang="ts">
	import { Checkbox, DropdownMenu } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { getLabel } from '../../core/labels.js';
	import type { ItemRow, ListItemsQuery } from '../../core/collections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { ITEM_ORDERS, type ItemOrder } from '../../core/item-lists.js';
	import { listItems } from '../../remote/admin-collections.remote.js';
	import DialogScroll from '../DialogScroll.svelte';
	import ListPagination from '../ListPagination.svelte';
	import SearchInput from '../SearchInput.svelte';
	import SortMenu from '../SortMenu.svelte';
	import StatusBadge from '../StatusBadge.svelte';

	interface Props {
		collection: CollectionDefinition;
		/** With checkboxes, instead of rows to click. */
		multiple?: boolean;
		/** Offers to choose all items on a page at once. */
		selectAll?: boolean;
		/** The fields that `describe` needs. */
		columns?: string[];
		takenFor?: ListItemsQuery['takenFor'];
		/** The id of an item to leave out. */
		exclude?: string;
		/** Those that are chosen already. They come before the others, unless that is turned off. */
		first?: ListItemsQuery['first'];
		isChosen: (item: ItemRow) => boolean;
		isDisabled?: (item: ItemRow) => boolean;
		/** More about an item, below its title. */
		describe?: (item: ItemRow) => string | undefined;
		onchoose: (items: ItemRow[], chosen: boolean) => void;
	}

	/**
	 * Searches the items of a collection, to choose some of them in a dialog. Its parts go right into the
	 * content of the dialog.
	 */
	let {
		collection,
		multiple = false,
		selectAll = false,
		columns = [],
		takenFor,
		exclude,
		first,
		isChosen,
		isDisabled = () => false,
		describe,
		onchoose
	}: Props = $props();

	let text = $state('');
	let search = $state('');
	let page = $state(1);
	let order = $state<ItemOrder>('newest');
	let chosenFirst = $state(true);
	let rows = $state<HTMLElement>();

	const list = $derived(
		await listItems({
			collection: collection.name,
			search,
			page,
			columns,
			takenFor,
			exclude,
			order,
			first: chosenFirst ? first : undefined
		})
	);
	/** What someone checks here stays where it is, so that no row moves away under the pointer. */
	const groups = $derived(
		[
			{ label: m.chosen_already(), items: list.items.filter(({ isFirst }) => isFirst) },
			{ label: m.others(), items: list.items.filter(({ isFirst }) => !isFirst) }
		].filter(({ items }) => items.length)
	);
	const isGrouped = $derived(list.items.some(({ isFirst }) => isFirst));
	const enabled = $derived(list.items.filter((item) => !isDisabled(item)));
	const chosen = $derived(enabled.filter(isChosen));

	function open(number: number) {
		page = number;
		rows?.scrollTo(0, 0);
	}

	function sort(nextOrder: ItemOrder, nextFirst: boolean) {
		order = nextOrder;
		chosenFirst = nextFirst;
		open(1);
	}

	const row =
		'flex w-full items-center gap-3 rounded-item px-3 py-2 text-left text-subhead focus-ring';
	const rowClass = (item: ItemRow) => [row, isDisabled(item) ? 'opacity-40' : 'hover:bg-accent'];
</script>

{#snippet content(item: ItemRow)}
	{const details = $derived(describe?.(item))}
	<span class="grid min-w-0 flex-1 grid-cols-1 gap-1">
		<span class="truncate">{item.title}</span>
		{#if details}<span class="truncate text-footnote text-muted-foreground">{details}</span>{/if}
	</span>
	{#if item.status === 'draft' && !collection.private}<StatusBadge status={item.status} />{/if}
{/snippet}

<div class="flex items-center gap-2">
	<SearchInput
		label={m.search({ label: getLabel(collection) })}
		class="max-w-none min-w-0"
		bind:text
		onsearch={(next: string) => {
			search = next;
			page = 1;
		}}
	/>
	<SortMenu
		orders={ITEM_ORDERS}
		value={order}
		onchange={(value: ItemOrder) => sort(value, chosenFirst)}
	>
		{#if first}
			<DropdownMenu.Separator />
			<DropdownMenu.CheckboxItem
				closeOnSelect
				bind:checked={() => chosenFirst, (value) => sort(order, value)}
			>
				{m.chosen_ones_at_the_top()}
			</DropdownMenu.CheckboxItem>
		{/if}
	</SortMenu>
</div>
{#if list.items.length}
	<DialogScroll bind:ref={rows} flush class="max-h-80 shrink overflow-y-auto">
		{#if multiple && selectAll}
			<!-- Stays at the top, on the color of the dialog. -->
			<label
				class="sticky top-0 z-10 flex items-center gap-3 border-b bg-popover px-(--card-padding) py-3 text-subhead"
			>
				<Checkbox.Root
					disabled={!enabled.length}
					bind:checked={
						() => enabled.length > 0 && chosen.length === enabled.length,
						(checked) => onchoose(enabled, checked)
					}
					indeterminate={chosen.length > 0 && chosen.length < enabled.length}
				/>
				{m.all_on_this_page()}
			</label>
		{/if}
		<div class="divide-y">
			{#each groups as { label, items } (label)}
				<div class="px-4 py-2">
					{#if isGrouped}
						<p class="px-3 py-2 text-footnote text-muted-foreground" aria-hidden="true">
							{label}
						</p>
					{/if}
					<ul aria-label={isGrouped ? label : getLabel(collection)}>
						{#each items as item (item.id)}
							<li>
								{#if multiple}
									<label class={rowClass(item)}>
										<Checkbox.Root
											aria-label={item.title}
											disabled={isDisabled(item)}
											bind:checked={() => isChosen(item), (checked) => onchoose([item], checked)}
										/>
										{@render content(item)}
									</label>
								{:else}
									<button
										type="button"
										class={rowClass(item)}
										disabled={isDisabled(item)}
										aria-current={isChosen(item) ? 'true' : undefined}
										onclick={() => onchoose([item], true)}
									>
										{@render content(item)}
									</button>
								{/if}
							</li>
						{/each}
					</ul>
				</div>
			{/each}
		</div>
	</DialogScroll>
{:else}
	<p class="text-center text-subhead text-muted-foreground">
		{search ? m.nothing_found() : m.nothing_in_yet({ label: getLabel(collection) })}
	</p>
{/if}
<ListPagination {list} onchange={open} />
