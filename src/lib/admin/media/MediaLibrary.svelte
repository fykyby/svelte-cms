<script lang="ts">
	import { Button, Card, InputGroup } from '@fykyby/svelte-ui';
	import SearchIcon from '@lucide/svelte/icons/search';
	import { onDestroy, type Snippet } from 'svelte';
	import { formatBytes, getExtension, type MediaItem } from '../../core/media.js';
	import { listMedia } from '../../remote/admin-media.remote.js';
	import MediaThumbnail from './MediaThumbnail.svelte';
	import MediaUploader from './MediaUploader.svelte';

	interface Props {
		imagesOnly?: boolean;
		onselect: (item: MediaItem) => void;
		/** Buttons on the card of each file. */
		actions?: Snippet<[MediaItem]>;
	}

	/** Uploads, searches and lists files. Used by the Media page and the picker. */
	let { imagesOnly = false, onselect, actions }: Props = $props();

	const PER_PAGE = 48;
	const noun = $derived(imagesOnly ? 'images' : 'files');

	let text = $state('');
	let search = $state('');
	let limit = $state(PER_PAGE);

	const list = $derived(await listMedia({ search, imagesOnly, limit }));

	let timer: ReturnType<typeof setTimeout>;
	function searchSoon() {
		clearTimeout(timer);
		timer = setTimeout(() => {
			search = text.trim();
			limit = PER_PAGE;
		}, 250);
	}
	onDestroy(() => clearTimeout(timer));
</script>

<div class="grid grid-cols-1 gap-6">
	<MediaUploader {imagesOnly} />

	{#if list.total || search}
		<InputGroup.Root>
			<InputGroup.Addon><SearchIcon /></InputGroup.Addon>
			<InputGroup.Input
				type="search"
				placeholder="Search {noun}"
				aria-label="Search {noun}"
				maxlength={200}
				bind:value={text}
				oninput={searchSoon}
			/>
		</InputGroup.Root>
	{/if}

	{#if list.items.length}
		<ul
			class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6"
			aria-label="Library"
		>
			{#each list.items as item (item.id)}
				<li>
					<!-- The button has the card's corners, as the card would cut off its focus ring. -->
					<Card.Root class="gap-0 overflow-visible py-0">
						<button
							type="button"
							class={[
								'grid w-full grid-cols-1 rounded-t-card text-left focus-ring',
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
							<span class="truncate px-4 pb-3 text-footnote text-muted-foreground">
								{#if item.image}
									{item.image.width} × {item.image.height}
								{:else}
									{[getExtension(item).toUpperCase(), formatBytes(item.size)]
										.filter(Boolean)
										.join(', ')}
								{/if}
							</span>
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

	{#if list.total > list.items.length}
		<Button.Root
			variant="outline"
			class="justify-self-center"
			onclick={() => (limit = Math.min(limit + PER_PAGE, 1000))}
		>
			Show more
		</Button.Root>
	{/if}
</div>
