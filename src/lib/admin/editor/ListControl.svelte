<script lang="ts">
	import { Button, Collapsible, Field } from '@fykyby/svelte-ui';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { tick, untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { readFields, summarize, type Fields } from '../../core/fields.js';
	import DragHandle from '../sortable/DragHandle.svelte';
	import { moveItem } from '../sortable/order.js';
	import { Sortable } from '../sortable/sortable.svelte.js';
	import type { FieldIssues } from './editor-state.svelte.js';
	import FieldsForm from './FieldsForm.svelte';

	interface Props {
		fields: Fields;
		/** The most items there can be. */
		max?: number;
		label: string;
		/** Edited in place. */
		items: Record<string, unknown>[];
		issues: FieldIssues;
		path: string;
	}

	let { fields, max, label, items = $bindable(), issues, path }: Props = $props();

	const sortable = new Sortable((from, to) => moveItem(items, from, to));

	let open = $state(true);
	/** The unfolded items. Kept by item, so that they stay unfolded when they move. */
	const unfolded = new SvelteSet<object>();
	let list = $state<HTMLElement>();

	const full = $derived(max !== undefined && items.length >= max);
	const isWrong = (index: number) =>
		Object.keys(issues).some((key) => key.startsWith(`${path}.${index}.`));

	// Mistakes must not stay hidden in a folded item.
	$effect(() => {
		const wrong = items.filter((_, index) => isWrong(index));
		untrack(() => {
			if (wrong.length) open = true;
			for (const item of wrong) unfolded.add(item);
		});
	});

	async function add() {
		const focused = document.activeElement;
		items.push(readFields(fields, {}));
		const added = items.at(-1);
		if (added) unfolded.add(added);
		open = true;

		await tick();
		// Not if someone was quicker and is already typing somewhere else.
		if (document.activeElement !== focused) return;
		list?.lastElementChild?.querySelector<HTMLElement>('input, textarea')?.focus();
	}
</script>

<Collapsible.Root bind:open role="group" aria-label={label}>
	<div class="flex items-center justify-between gap-3">
		<Collapsible.Trigger
			class="group flex h-10 min-w-0 items-center gap-2 rounded-control pr-3 text-subhead font-medium focus-ring invalid-ring"
			aria-invalid={issues[path] ? 'true' : undefined}
		>
			<ChevronRightIcon
				class="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-glass group-data-[state=open]:rotate-90"
			/>
			<span class="truncate">{label}</span>
			<span class="font-normal text-muted-foreground tabular-nums">
				{items.length}{max === undefined ? '' : ` of ${max}`}
			</span>
		</Collapsible.Trigger>
		<Button.Root
			variant="outline"
			size="sm"
			aria-label="Add to {label}"
			disabled={full}
			onclick={add}
		>
			<PlusIcon data-icon="inline-start" /> Add
		</Button.Root>
	</div>
	<!-- Outside the content, so that it also shows while the list is folded. -->
	<Field.Error errors={issues[path]} class="pt-2" />

	<Collapsible.Content>
		{#if items.length}
			<ol bind:this={list} class="grid grid-cols-1 gap-2 pt-2">
				{#each items as item, index (item)}
					{const name = $derived(`${label} ${index + 1}`)}
					{const summary = $derived(summarize(fields, item))}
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
								<div class="px-4 pt-2 pb-4">
									<FieldsForm
										{fields}
										bind:values={items[index]}
										{issues}
										prefix="{path}.{index}."
									/>
								</div>
							</Collapsible.Content>
						</Collapsible.Root>
					</li>
				{/each}
			</ol>
		{:else}
			<p class="pt-2 text-footnote text-muted-foreground">Nothing here yet.</p>
		{/if}
	</Collapsible.Content>
</Collapsible.Root>
