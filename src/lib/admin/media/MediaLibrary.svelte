<script lang="ts">
	import { Card } from '@fykyby/svelte-ui';
	import type { Snippet } from 'svelte';
	import type { MediaItem } from '../../core/media.js';
	import { listMedia } from '../../remote/admin-media.remote.js';
	import ListPagination from '../ListPagination.svelte';
	import SearchInput from '../SearchInput.svelte';
	import Toolbar from '../Toolbar.svelte';
	import MediaDetails from './MediaDetails.svelte';
	import MediaThumbnail from './MediaThumbnail.svelte';

	interface Props {
		imagesOnly?: boolean;
		/** Always as high as the room there is, and closer together. */
		inDialog?: boolean;
		/** Which page of the list is open. New files are on the first one. */
		page?: number;
		onselect: (item: MediaItem) => void;
		/** Buttons next to the search. */
		toolbar?: Snippet;
		/** Buttons on the card of each file. */
		actions?: Snippet<[MediaItem]>;
	}

	/** Searches and lists files. Used by the Media page and the picker. */
	let {
		imagesOnly = false,
		inDialog = false,
		page = $bindable(1),
		onselect,
		toolbar,
		actions
	}: Props = $props();

	const noun = $derived(imagesOnly ? 'images' : 'files');

	let text = $state('');
	let search = $state('');
	let element: HTMLElement;
	let panel = $state<HTMLElement>();

	const list = $derived(await listMedia({ search, imagesOnly, page }));

	function find(text: string) {
		search = text;
		page = 1;
	}

	function open(number: number) {
		page = number;
		// The buttons are at the bottom, but the new page starts at the top.
		panel?.scrollTo(0, 0);
		// In a low window, the page scrolls instead.
		if (!inDialog) element.scrollIntoView();
	}
</script>

<!-- A container, as the picker is much narrower than the window. -->
<div
	bind:this={element}
	class={[
		'@container',
		'flex flex-col',
		inDialog ? 'min-h-60 flex-1 gap-4' : 'scroll-mt-22 gap-6 cms-fill:grow'
	]}
>
	{#if list.total || search || toolbar}
		<Toolbar actions={toolbar}>
			{#if list.total || search}
				<!-- As wide as the files, unless it shares its row with buttons. -->
				<SearchInput
					label="Search {noun}"
					class={toolbar ? undefined : 'max-w-none'}
					bind:text
					onsearch={find}
				/>
			{/if}
		</Toolbar>
	{/if}

	<!-- Only the files scroll, so that the search and pages stay in view. On the page, there is always
	     room for a row of them: a window that is too low for that scrolls as well. -->
	<div
		class={[
			'flex flex-col',
			inDialog ? 'min-h-0 flex-1' : 'cms-fill:min-h-96 cms-fill:flex-1 cms-fill:basis-0'
		]}
	>
		<!-- `relative` keeps hidden inputs from making the page longer. -->
		<div
			bind:this={panel}
			class={[
				'relative',
				inDialog
					? 'flex-1 overflow-y-auto rounded-panel border p-4'
					: 'cms-fill:min-h-0 cms-fill:overflow-y-auto cms-fill:overscroll-contain cms-fill:rounded-card cms-fill:border cms-fill:p-4'
			]}
		>
			{#if list.items.length}
				<ul
					class="grid grid-cols-2 gap-4 @lg:grid-cols-3 @4xl:grid-cols-4 @6xl:grid-cols-6"
					aria-label="Library"
				>
					{#each list.items as item (item.id)}
						<li>
							<!-- The button has the card's corners, as the card would cut off its focus ring. -->
							<Card.Root class="h-full gap-0 overflow-visible py-0">
								<button
									type="button"
									class={[
										'grid w-full flex-1 grid-cols-1 content-start rounded-t-card text-left focus-ring',
										!actions && 'rounded-b-card'
									]}
									aria-label={item.name}
									onclick={() => onselect(item)}
								>
									<MediaThumbnail
										{item}
										sizes="(min-width: 640px) 240px, 50vw"
										class="w-full rounded-t-card transition-opacity duration-200 ease-glass hover:opacity-80"
									/>
									<span class="truncate px-4 pt-3 text-subhead">{item.name}</span>
									<span class="px-4 pt-2 pb-4"><MediaDetails {item} /></span>
								</button>
								{#if actions}
									<div class="border-t p-2">{@render actions(item)}</div>
								{/if}
							</Card.Root>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="text-center text-subhead text-muted-foreground">
					{search ? `No ${noun} found.` : `No ${noun} yet.`}
				</p>
			{/if}
		</div>
	</div>

	<ListPagination {list} onchange={open} />
</div>
