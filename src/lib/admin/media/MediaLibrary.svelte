<script lang="ts">
	import { Button, Card, Checkbox } from '@fykyby/svelte-ui';
	import MaximizeIcon from '@lucide/svelte/icons/maximize-2';
	import type { Snippet } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import {
		DEFAULT_MEDIA_VIEW,
		MEDIA_ORDERS,
		type MediaItem,
		type MediaOrder,
		type MediaView
	} from '../../core/media.js';
	import { listMedia } from '../../remote/admin-media.remote.js';
	import { Selection } from '../bulk/selection.svelte.js';
	import SelectAllCheckbox from '../bulk/SelectAllCheckbox.svelte';
	import DialogScroll from '../DialogScroll.svelte';
	import ListPagination from '../ListPagination.svelte';
	import SearchInput from '../SearchInput.svelte';
	import SortMenu from '../SortMenu.svelte';
	import Toolbar from '../Toolbar.svelte';
	import MediaDetails from './MediaDetails.svelte';
	import MediaFilters from './MediaFilters.svelte';
	import MediaPreview from './MediaPreview.svelte';
	import MediaThumbnail from './MediaThumbnail.svelte';

	interface Props {
		imagesOnly?: boolean;
		/** Leaves out private files. */
		usableOnly?: boolean;
		/** Always as high as the room there is. */
		inDialog?: boolean;
		/** Which page of the list is open. */
		page?: number;
		/** New files are at the start of the default one. */
		view?: MediaView;
		onselect: (item: MediaItem) => void;
		/** Buttons next to the search. */
		toolbar?: Snippet;
		/** Takes the place of `toolbar` while files are selected. Without it, they can't be. */
		bulkActions?: Snippet<[Selection<MediaItem>]>;
		/** Buttons on the card of each file. */
		actions?: Snippet<[MediaItem]>;
	}

	/** Searches, sorts, filters and lists files. Used by the Media page and the picker. */
	let {
		imagesOnly = false,
		usableOnly = false,
		inDialog = false,
		page = $bindable(1),
		view = $bindable(DEFAULT_MEDIA_VIEW),
		onselect,
		toolbar,
		bulkActions,
		actions
	}: Props = $props();

	let text = $state('');
	let search = $state('');
	let element: HTMLElement;
	let panel = $state<HTMLElement>();
	let previewed = $state.raw<MediaItem>();

	const list = $derived(await listMedia({ search, imagesOnly, usableOnly, page, ...view }));
	const isNarrowed = $derived(!!(search || view.type || view.usage || view.access || view.alt));

	const selection = new Selection(
		() => list.items,
		() => [search, page, view]
	);

	const centered = $derived(!list.items.length && 'flex flex-col justify-center');

	function find(text: string) {
		search = text;
		page = 1;
	}

	function change(changes: Partial<MediaView>) {
		view = { ...view, ...changes };
		page = 1;
		panel?.scrollTo(0, 0);
	}

	function open(number: number) {
		page = number;
		// The buttons are at the bottom, but the new page starts at the top.
		panel?.scrollTo(0, 0);
		// In a low window, the page scrolls instead.
		if (!inDialog) element.scrollIntoView();
	}
</script>

{#snippet buttons()}
	{#if bulkActions && selection.rows.length}
		{@render bulkActions(selection)}
	{:else}
		{@render toolbar?.()}
	{/if}
{/snippet}

{#snippet files()}
	{#if list.items.length}
		<ul
			class="grid grid-cols-2 gap-4 @lg:grid-cols-3 @4xl:grid-cols-4 @6xl:grid-cols-6"
			aria-label={m.library()}
		>
			{#each list.items as item (item.id)}
				<li class="relative">
					<!-- The button has the card's corners, as the card would cut off its focus ring. -->
					<Card.Root
						class={[
							'h-full gap-0 overflow-visible rounded-item py-0',
							bulkActions && selection.has(item) && 'outline-2 outline-primary'
						]}
					>
						<button
							type="button"
							class={[
								'grid w-full flex-1 grid-cols-1 content-start rounded-t-item text-left focus-ring',
								!actions && 'rounded-b-item'
							]}
							aria-label={item.name}
							onclick={() => onselect(item)}
						>
							<MediaThumbnail
								{item}
								sizes="(min-width: 640px) 240px, 50vw"
								class="w-full rounded-t-item transition-opacity duration-200 ease-glass hover:opacity-80"
							/>
							<span class="truncate px-4 pt-3 text-subhead">{item.name}</span>
							<span class="px-4 pt-2 pb-4"><MediaDetails {item} /></span>
						</button>
						{#if actions}
							<div class="border-t p-2">{@render actions(item)}</div>
						{/if}
					</Card.Root>
					{#if bulkActions}
						<!-- A label, so that a click just beside the checkbox doesn't open the file. Checkboxes are
						     see-through, but this one is on an image. -->
						<label
							class="absolute top-2 left-2 grid size-8 place-items-center [--glass-bg-thin:var(--glass-bg-thick)]"
						>
							<Checkbox.Root
								aria-label={m.select({ name: item.name })}
								bind:checked={
									() => selection.has(item), (selected) => selection.set(item, selected)
								}
							/>
						</label>
					{/if}
					{#if item.image}
						<Button.Root
							variant="ghost"
							size="icon-sm"
							class="absolute top-2 right-2 glass hover:tint"
							title={m.preview()}
							aria-label={m.preview_label({ name: item.name })}
							onclick={() => (previewed = item)}
						>
							<MaximizeIcon />
						</Button.Root>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-center text-subhead text-muted-foreground">
			{#if isNarrowed}
				{imagesOnly ? m.no_images_found() : m.no_files_found()}
			{:else}
				{imagesOnly ? m.no_images_yet() : m.no_files_yet()}
			{/if}
		</p>
	{/if}
{/snippet}

<!-- A container, as the picker is much narrower than the window. -->
<div
	bind:this={element}
	class={[
		'@container',
		'flex flex-col',
		inDialog ? 'min-h-80 flex-1 gap-(--card-padding)' : 'scroll-mt-22 gap-6 cms-fill:grow'
	]}
>
	{#if list.total || isNarrowed || toolbar}
		<div class={['flex flex-col', inDialog ? 'gap-4' : 'gap-6']}>
			<Toolbar actions={toolbar && buttons}>
				{#if list.total || isNarrowed}
					<!-- As wide as the files, unless it shares its row with buttons. -->
					<SearchInput
						label={imagesOnly ? m.search_images() : m.search_files()}
						class={toolbar ? undefined : 'max-w-none'}
						bind:text
						onsearch={find}
					/>
				{/if}
			</Toolbar>
			{#if list.total || isNarrowed}
				<!-- Not a `Toolbar`, so that the order stays on the right when the filters wrap. -->
				<div class="flex items-start justify-between gap-3">
					{#if imagesOnly}
						<!-- They are all of the same type, so there is nothing to filter by. -->
						<p class="self-center text-footnote text-muted-foreground">
							{list.total}
							{list.total === 1 ? 'image' : 'images'}
						</p>
					{:else}
						<div class="flex flex-wrap items-center gap-3 max-sm:gap-2">
							{#if bulkActions && list.items.length}
								<SelectAllCheckbox {selection} />
							{/if}
							<MediaFilters {view} typeOnly={inDialog} onchange={change} />
						</div>
					{/if}
					<SortMenu
						size="sm"
						orders={MEDIA_ORDERS}
						value={view.order}
						onchange={(order: MediaOrder) => change({ order })}
					/>
				</div>
			{/if}
		</div>
	{/if}

	<!-- Only the files scroll, between lines from edge to edge, so that the search and pages stay in
	     view. On the page, there is always room for a row of them: a window that is too low for that
	     scrolls as well. -->
	{#if inDialog}
		<!-- Cards are darker than dialogs in dark mode, so here they get the color of the dialog. -->
		<DialogScroll
			bind:ref={panel}
			flush
			class={[
				'flex-1 overflow-y-auto p-(--card-padding) [--glass-bg:var(--glass-bg-thick)]',
				centered
			]}
		>
			{@render files()}
		</DialogScroll>
	{:else}
		<!-- `relative` keeps hidden inputs from making the page longer. -->
		<div
			bind:this={panel}
			class={[
				'relative cms-fill:-mx-6 cms-fill:min-h-96 cms-fill:flex-1 cms-fill:basis-0 cms-fill:border-y cms-fill:p-6',
				'cms-fill:overflow-y-auto cms-fill:overscroll-contain',
				'cms-fill:cms-last:-mb-6 cms-fill:cms-last:border-b-0',
				centered
			]}
		>
			{@render files()}
		</div>
	{/if}

	<ListPagination {list} onchange={open} />
</div>

{#if previewed?.image}
	<MediaPreview item={previewed} image={previewed.image} onclose={() => (previewed = undefined)} />
{/if}
