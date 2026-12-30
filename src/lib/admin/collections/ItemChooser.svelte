<script lang="ts">
	import { Button, Checkbox, DropdownMenu } from '@fykyby/svelte-ui';
	import ArrowUpDownIcon from '@lucide/svelte/icons/arrow-up-down';
	import type { ItemRow, ListItemsQuery } from '../../core/collections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { ITEM_ORDERS, type ItemOrder } from '../../core/item-lists.js';
	import { listItems } from '../../remote/admin-collections.remote.js';
	import ListPagination from '../ListPagination.svelte';
	import SearchInput from '../SearchInput.svelte';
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

	/** Searches the items of a collection, to choose some of them in a dialog. */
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
			{ label: 'Chosen already', items: list.items.filter(({ isFirst }) => isFirst) },
			{ label: 'Others', items: list.items.filter(({ isFirst }) => !isFirst) }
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
	{#if item.status === 'draft'}<StatusBadge status={item.status} />{/if}
{/snippet}

<div class="grid grid-cols-1 gap-4">
	<div class="flex items-center gap-2">
		<SearchInput
			label="Search {collection.label}"
			class="max-w-none min-w-0"
			bind:text
			onsearch={(next: string) => {
				search = next;
				page = 1;
			}}
		/>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button.Root
						{...props}
						variant="outline"
						title="Sort"
						aria-label="Sort: {ITEM_ORDERS[order]}"
						class="max-sm:w-10 max-sm:px-0 max-sm:has-data-[icon=inline-start]:pl-0"
					>
						<ArrowUpDownIcon data-icon="inline-start" />
						<span class="max-sm:hidden">{ITEM_ORDERS[order]}</span>
					</Button.Root>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="w-56">
				<DropdownMenu.RadioGroup bind:value={() => order, (value) => sort(value, chosenFirst)}>
					{#each Object.entries(ITEM_ORDERS) as [value, label] (value)}
						<DropdownMenu.RadioItem closeOnSelect {value}>{label}</DropdownMenu.RadioItem>
					{/each}
				</DropdownMenu.RadioGroup>
				{#if first}
					<DropdownMenu.Separator />
					<DropdownMenu.CheckboxItem
						closeOnSelect
						bind:checked={() => chosenFirst, (value) => sort(order, value)}
					>
						Chosen ones at the top
					</DropdownMenu.CheckboxItem>
				{/if}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</div>
	{#if list.items.length}
		<div class="overflow-hidden rounded-panel border">
			{#if multiple && selectAll}
				<label class="flex items-center gap-3 border-b px-5 py-3 text-subhead">
					<Checkbox.Root
						disabled={!enabled.length}
						bind:checked={
							() => enabled.length > 0 && chosen.length === enabled.length,
							(checked) => onchoose(enabled, checked)
						}
						indeterminate={chosen.length > 0 && chosen.length < enabled.length}
					/>
					All on this page
				</label>
			{/if}
			<!-- The buttons of the dialog stay in view. -->
			<div bind:this={rows} class="max-h-80 divide-y overflow-y-auto">
				{#each groups as { label, items } (label)}
					<div class="p-2">
						{#if isGrouped}
							<p class="px-3 py-2 text-footnote text-muted-foreground" aria-hidden="true">
								{label}
							</p>
						{/if}
						<ul aria-label={isGrouped ? label : collection.label}>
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
		</div>
	{:else}
		<p class="text-center text-subhead text-muted-foreground">
			{search ? 'Nothing found.' : `Nothing in ${collection.label} yet.`}
		</p>
	{/if}
	<ListPagination {list} onchange={open} />
</div>
