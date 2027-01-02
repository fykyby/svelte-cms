<script lang="ts">
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { m } from '../../paraglide/messages.js';
	import { getItemsNoun } from '../../core/labels.js';
	import { findCollection } from '../../core/config.js';
	import type { PageSummary } from '../../core/page-settings.js';
	import { listPages } from '../../remote/admin-pages.remote.js';
	import { getConfig } from '../config-context.js';
	import DialogScroll from '../DialogScroll.svelte';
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

	/** Searches the pages, to choose one in a dialog. Its parts go right into the content of the dialog. */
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

<!-- Around it, as it grows to fill its row. -->
<div class="flex">
	<SearchInput
		label={m.search_pages()}
		class="max-w-none min-w-0"
		bind:text
		onsearch={(next: string) => {
			search = next;
			page = 1;
		}}
	/>
</div>
{#if list.items.length}
	<DialogScroll bind:ref={rows} flush class="max-h-80 shrink overflow-y-auto">
		<div class="px-4 py-2">
			<ul aria-label={m.pages()}>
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
										? m.choose_one_of_the({ itemsNoun: getItemsNoun(collection) })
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
	</DialogScroll>
{:else}
	<p class="text-center text-subhead text-muted-foreground">
		{search ? m.nothing_found() : m.no_pages_yet()}
	</p>
{/if}
<ListPagination {list} onchange={open} />
