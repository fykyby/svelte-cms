<script lang="ts" generics="Item extends object">
	import { Button, Collapsible, DragDrop } from '@fykyby/svelte-ui';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { tick, untrack, type Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { m } from '../../paraglide/messages.js';
	import { hasPassage } from '../../core/text/passages.js';
	import { getShownPassage } from '../seo/seo-view.svelte.js';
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
		empty = m.nothing_here_yet(),
		actions,
		form,
		footer
	}: Props = $props();

	let open = $state(true);
	/** The unfolded items. Kept by item, so that they stay unfolded when they move. */
	const unfolded = new SvelteSet<object>();
	let list = $state<HTMLUListElement | null>(null);

	const full = $derived(max !== undefined && items.length >= max);
	const nameOf = (item: Item) => `${itemLabel} ${items.indexOf(item) + 1}`;

	// Mistakes must not stay hidden in a folded item.
	$effect(() => {
		const wrong = items.filter((_, index) => isWrong(index));
		untrack(() => {
			for (const item of wrong) unfolded.add(item);
		});
	});

	// Neither must a passage that the panel for SEO leads to.
	const getPassage = getShownPassage();
	$effect(() => {
		const passage = getPassage?.();
		if (!passage) return;
		untrack(() => {
			for (const item of items.filter((item) => hasPassage(item, passage.text))) {
				unfolded.add(item);
				open = true;
			}
		});
	});

	function add() {
		return openNew(() => {
			onadd();
			return items.length - 1;
		});
	}

	/** Adds a copy of an item below it. */
	function duplicate(index: number) {
		const item = items[index];
		if (!item) return;
		const copy: unknown = $state.snapshot(item);
		return openNew(() => {
			items.splice(index + 1, 0, copy as Item);
			return index + 1;
		});
	}

	/** Unfolds an item that was just added, to type in it. `insert` says where it is. */
	async function openNew(insert: () => number) {
		const focused = document.activeElement;
		const index = insert();
		const added = items[index];
		if (added) unfolded.add(added);
		open = true;

		await tick();
		// Not if someone was quicker and is already typing somewhere else.
		if (document.activeElement !== focused) return;
		list?.children[index]?.querySelector<HTMLElement>('input, textarea')?.focus();
	}
</script>

{#snippet buttons()}
	{@render actions?.()}
	<Button.Root
		variant="outline"
		size="sm"
		aria-label={m.add_to({ label })}
		disabled={full}
		onclick={add}
	>
		<PlusIcon data-icon="inline-start" />
		{m.add()}
	</Button.Root>
{/snippet}

<CollapsibleSection
	{label}
	details={max === undefined ? String(items.length) : m.of_max({ count: items.length, max })}
	bind:open
	wrong={items.some((_, index) => isWrong(index))}
	{errors}
	actions={buttons}
>
	{#if items.length}
		<DragDrop.Root class="relative">
			<DragDrop.List
				bind:ref={list}
				bind:items
				getLabel={nameOf}
				class="gap-2 pt-2"
				itemClass="rounded-panel border data-lifted:bg-popover data-lifted:shadow-md"
			>
				{#snippet item(item: Item)}
					<!-- Its place in `items`, which only change once it is dropped. -->
					{const index = $derived(items.indexOf(item))}
					{const name = $derived(nameOf(item))}
					{const summary = $derived(summarize(item))}
					<Collapsible.Root
						role="group"
						aria-label={name}
						bind:open={
							() => unfolded.has(item),
							(open) => (open ? unfolded.add(item) : unfolded.delete(item))
						}
					>
						<div class="flex h-12 items-center px-1">
							<DragDrop.Handle size="icon" />
							<Collapsible.Trigger
								class="group flex h-10 min-w-0 flex-1 items-center gap-2 rounded-control px-1 text-left text-subhead focus-ring"
							>
								<span class={['truncate', !summary && 'text-muted-foreground']}>
									{summary ?? m.empty()}
								</span>
								<ChevronRightIcon
									class="ml-auto size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-glass group-data-[state=open]:rotate-90"
								/>
							</Collapsible.Trigger>
							<Button.Root
								variant="ghost"
								size="icon"
								aria-label={m.duplicate_named({ name })}
								disabled={full}
								onclick={() => duplicate(index)}
							>
								<CopyIcon />
							</Button.Root>
							<Button.Root
								variant="ghost"
								size="icon"
								aria-label={m.remove_named({ label: name })}
								onclick={() => items.splice(index, 1)}
							>
								<TrashIcon />
							</Button.Root>
						</div>
						<Collapsible.Content>
							<div class="px-4 pt-2 pb-4">{@render form(item, index)}</div>
						</Collapsible.Content>
					</Collapsible.Root>
				{/snippet}
			</DragDrop.List>
		</DragDrop.Root>
	{:else}
		<p class="pt-2 text-footnote text-muted-foreground">{empty}</p>
	{/if}
	{@render footer?.()}
</CollapsibleSection>
