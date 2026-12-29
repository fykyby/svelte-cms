<script lang="ts" generics="Item extends object">
	import { Button, Collapsible } from '@fykyby/svelte-ui';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { tick, untrack, type Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import DragHandle from '../sortable/DragHandle.svelte';
	import { moveItem } from '../sortable/order.js';
	import { Sortable } from '../sortable/sortable.svelte.js';
	import CollapsibleSection from './CollapsibleSection.svelte';

	interface Props {
		label: string;
		/** What one item is called, before its number. Defaults to the label. */
		itemLabel?: string;
		/** Edited in place. */
		items: Item[];
		/** The most items there can be. */
		max?: number;
		/** Shown while an item is folded. */
		summarize: (item: Item) => string | undefined;
		isWrong: (index: number) => boolean;
		errors?: string[];
		/** Adds an item to the end. */
		onadd: () => void;
		/** Shown while there are no items. */
		empty?: string;
		/** More buttons, before the one to add an item. */
		actions?: Snippet;
		/** The form of an item. */
		form: Snippet<[item: Item, index: number]>;
		/** Below the items. */
		footer?: Snippet;
	}

	let {
		label,
		itemLabel = label,
		items = $bindable(),
		max,
		summarize,
		isWrong,
		errors,
		onadd,
		empty = 'Nothing here yet.',
		actions,
		form,
		footer
	}: Props = $props();

	const sortable = new Sortable((from, to) => moveItem(items, from, to));

	let open = $state(true);
	/** The unfolded items. Kept by item, so that they stay unfolded when they move. */
	const unfolded = new SvelteSet<object>();
	let list = $state<HTMLElement>();

	const full = $derived(max !== undefined && items.length >= max);

	// Mistakes must not stay hidden in a folded item.
	$effect(() => {
		const wrong = items.filter((_, index) => isWrong(index));
		untrack(() => {
			for (const item of wrong) unfolded.add(item);
		});
	});

	async function add() {
		const focused = document.activeElement;
		onadd();
		const added = items.at(-1);
		if (added) unfolded.add(added);
		open = true;

		await tick();
		// Not if someone was quicker and is already typing somewhere else.
		if (document.activeElement !== focused) return;
		list?.lastElementChild?.querySelector<HTMLElement>('input, textarea')?.focus();
	}
</script>

{#snippet buttons()}
	{@render actions?.()}
	<Button.Root
		variant="outline"
		size="sm"
		aria-label="Add to {label}"
		disabled={full}
		onclick={add}
	>
		<PlusIcon data-icon="inline-start" /> Add
	</Button.Root>
{/snippet}

<CollapsibleSection
	{label}
	details="{items.length}{max === undefined ? '' : ` of ${max}`}"
	bind:open
	wrong={items.some((_, index) => isWrong(index))}
	{errors}
	actions={buttons}
>
	{#if items.length}
		<ol bind:this={list} class="grid grid-cols-1 gap-2 pt-2">
			{#each items as item, index (item)}
				{const name = $derived(`${itemLabel} ${index + 1}`)}
				{const summary = $derived(summarize(item))}
				<li
					data-sortable-item
					aria-label={name}
					style={sortable.style(index)}
					class={['rounded-panel border', sortable.isDragged(index) && 'bg-popover shadow-md']}
				>
					<Collapsible.Root
						bind:open={
							() => unfolded.has(item),
							(open) => (open ? unfolded.add(item) : unfolded.delete(item))
						}
					>
						<div class="flex h-12 items-center px-1">
							<DragHandle {sortable} {index} label={name} count={items.length} />
							<Collapsible.Trigger
								class="group flex h-10 min-w-0 flex-1 items-center gap-2 rounded-control px-1 text-left text-subhead focus-ring"
							>
								<span class={['truncate', !summary && 'text-muted-foreground']}>
									{summary ?? 'Empty'}
								</span>
								<ChevronRightIcon
									class="ml-auto size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-glass group-data-[state=open]:rotate-90"
								/>
							</Collapsible.Trigger>
							<Button.Root
								variant="ghost"
								size="icon"
								aria-label="Remove {name}"
								onclick={() => items.splice(index, 1)}
							>
								<TrashIcon />
							</Button.Root>
						</div>
						<Collapsible.Content>
							<div class="px-4 pt-2 pb-4">{@render form(item, index)}</div>
						</Collapsible.Content>
					</Collapsible.Root>
				</li>
			{/each}
		</ol>
	{:else}
		<p class="pt-2 text-footnote text-muted-foreground">{empty}</p>
	{/if}
	{@render footer?.()}
</CollapsibleSection>
