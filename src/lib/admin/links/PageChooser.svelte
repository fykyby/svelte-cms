<script lang="ts">
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { findCollection } from '../../core/config.js';
	import type { PageSummary } from '../../core/page-settings.js';
	import { listPages } from '../../remote/admin-pages.remote.js';
	import { getConfig } from '../config-context.js';
	import ListPagination from '../ListPagination.svelte';
	import SearchInput from '../SearchInput.svelte';
	import StatusBadge from '../StatusBadge.svelte';

	interface Props {
		isChosen: (page: PageSummary) => boolean;
		/** Leaves out the pages of collections. */
		singleOnly?: boolean;
		/** Also called for the page of a collection, which stands for all of its items. */
		onchoose: (page: PageSummary) => void;
	}

	/** Searches the pages, to choose one in a dialog. */
	let { isChosen, singleOnly = false, onchoose }: Props = $props();

	const config = getConfig();

	let text = $state('');
	let search = $state('');
	let page = $state(1);
	let rows = $state<HTMLElement>();

	const list = $derived(await listPages({ search, page, singleOnly }));

	function open(number: number) {
		page = number;
		rows?.scrollTo(0, 0);
	}
</script>

<!-- In low windows, the list gets shorter than usual. -->
<div class="flex flex-col gap-4 cms-tall:min-h-0">
	<SearchInput
		label="Search pages"
		class="max-w-none min-w-0"
		bind:text
		onsearch={(next: string) => {
			search = next;
			page = 1;
		}}
	/>
	{#if list.items.length}
		<div class="flex flex-col overflow-hidden rounded-panel border cms-tall:min-h-0">
			<div bind:this={rows} class="max-h-80 min-h-16 overflow-y-auto p-2">
				<ul aria-label="Pages">
					{#each list.items as item (item.id)}
						{const collection = $derived(
							item.collection === null ? undefined : findCollection(config, item.collection)
						)}
						{const isGone = $derived(item.collection !== null && !collection)}
						<li>
							<button
								type="button"
								class={[
									'flex w-full items-center gap-3 rounded-item px-3 py-2 text-left text-subhead focus-ring',
									isGone ? 'opacity-40' : 'hover:bg-accent'
								]}
								disabled={isGone}
								aria-current={isChosen(item) ? 'true' : undefined}
								onclick={() => onchoose(item)}
							>
								<span class="grid min-w-0 flex-1 grid-cols-1 gap-1">
									<span class="truncate">{item.path}</span>
									<span class="truncate text-footnote text-muted-foreground">
										{collection
											? `Choose one of the ${collection.label.toLowerCase()}`
											: item.title}
									</span>
								</span>
								{#if item.status === 'draft'}<StatusBadge status={item.status} />{/if}
								{#if collection}
									<ChevronRightIcon class="size-4 shrink-0 text-muted-foreground" />
								{/if}
							</button>
						</li>
					{/each}
				</ul>
			</div>
		</div>
	{:else}
		<p class="text-center text-subhead text-muted-foreground">
			{search ? 'Nothing found.' : 'No pages yet.'}
		</p>
	{/if}
	<ListPagination {list} onchange={open} />
</div>
