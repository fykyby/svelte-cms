<script lang="ts">
	import { Button, Dialog, Field, Switch, Textarea, toast } from '@fykyby/svelte-ui';
	import type { RemoteQueryUpdate } from '$app/server';
	import { SvelteMap } from 'svelte/reactivity';
	import { m } from '../../paraglide/messages.js';
	import type { MediaItem } from '../../core/media.js';
	import { listMedia, saveAlts } from '../../remote/admin-media.remote.js';
	import DialogScroll from '../DialogScroll.svelte';
	import FormAlerts from '../FormAlerts.svelte';
	import ListPagination from '../ListPagination.svelte';
	import MediaPreview from './MediaPreview.svelte';
	import MediaThumbnail from './MediaThumbnail.svelte';

	interface Props {
		/** Leaves out images that aren't used anywhere. */
		usedOnly?: boolean;
		/** What else to load again, besides the library. */
		updates?: RemoteQueryUpdate[];
		onclose: () => void;
	}

	/** Goes through the images without an alt text. */
	let { usedOnly = false, updates = [], onclose }: Props = $props();

	let open = $state(true);
	let page = $state(1);
	let panel = $state<HTMLElement>();
	let previewed = $state.raw<MediaItem>();
	/** What was typed, also on other pages of the list. */
	const changes = new SvelteMap<string, { alt: string; decorative: boolean }>();
	const filled = $derived(
		[...changes].filter(([, { alt, decorative }]) => decorative || alt.trim())
	);

	const list = $derived(
		await listMedia({
			search: '',
			imagesOnly: true,
			// Nobody else sees the others.
			usableOnly: true,
			page,
			order: 'newest',
			alt: 'empty',
			...(usedOnly ? { usage: 'used' as const } : {})
		})
	);

	const uid = $props.id();
	const save = saveAlts.for(uid);

	const form = save.enhance(async (form) => {
		const saved = filled.map(([id]) => id);
		if (!(await form.submit().updates(listMedia, ...updates)) || !save.result) return;
		toast.success(m.images_saved({ count: saved.length }));
		for (const id of saved) changes.delete(id);
		// The next ones have taken their place.
		if (list.total) panel?.scrollTo(0, 0);
		else open = false;
	});

	const change = (id: string, values: Partial<{ alt: string; decorative: boolean }>) =>
		changes.set(id, { ...{ alt: '', decorative: false }, ...changes.get(id), ...values });
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex max-h-[calc(100svh-2rem)] flex-col sm:max-w-2xl">
		<Dialog.Header>
			<Dialog.Title>{m.images_without_alt_text_title()}</Dialog.Title>
			<Dialog.Description>
				{m.alt_text_describes_an_image_to_people()}
			</Dialog.Description>
		</Dialog.Header>
		{#if list.total}
			<DialogScroll bind:ref={panel} flush class="min-h-40 flex-1 overflow-y-auto">
				<ul class="divide-y">
					{#each list.items as item (item.id)}
						{const values = $derived(changes.get(item.id))}
						<li class="flex gap-4 px-(--card-padding) py-4 max-sm:flex-col">
							<button
								type="button"
								class="size-24 shrink-0 self-start rounded-card focus-ring transition-opacity duration-200 ease-glass hover:opacity-80"
								title={m.preview()}
								aria-label={m.preview_label({ name: item.name })}
								onclick={() => (previewed = item)}
							>
								<MediaThumbnail {item} sizes="96px" class="size-24 rounded-card" />
							</button>
							<div
								class="grid min-w-0 flex-1 grid-cols-1 gap-3"
								role="group"
								aria-label={item.name}
							>
								<p class="truncate text-subhead font-medium">{item.name}</p>
								{#if !values?.decorative}
									<Field.Root>
										<Field.Label class="sr-only">{m.alt_text()}</Field.Label>
										<Textarea.Root
											placeholder={m.alt_text()}
											maxlength={500}
											bind:value={
												() => values?.alt ?? '',
												(alt) => change(item.id, { alt: String(alt ?? '') })
											}
										/>
									</Field.Root>
								{/if}
								<Field.Root>
									<div class="flex items-center gap-3">
										<Switch.Root
											bind:checked={
												() => values?.decorative ?? false,
												(decorative) => change(item.id, { decorative })
											}
										/>
										<Field.Label>{m.only_decoration()}</Field.Label>
									</div>
								</Field.Root>
							</div>
						</li>
					{/each}
				</ul>
			</DialogScroll>
			<ListPagination
				{list}
				onchange={(number: number) => {
					page = number;
					panel?.scrollTo(0, 0);
				}}
			/>
			<form {...form} class="grid gap-6" novalidate>
				<FormAlerts issues={save.fields.allIssues()} />
				<input
					{...save.fields.changes.as(
						'hidden',
						JSON.stringify(filled.map(([id, values]) => ({ id, ...values })))
					)}
				/>
				<Dialog.Footer>
					<p class="mr-auto self-center text-subhead text-muted-foreground" role="status">
						{m.of_filled_in({ count: filled.length, count2: list.total })}
					</p>
					<Button.Root type="submit" disabled={!filled.length} loading={!!save.pending}>
						{m.save()}
					</Button.Root>
				</Dialog.Footer>
			</form>
		{:else}
			<p class="py-6 text-center text-subhead text-muted-foreground">
				{m.every_image_that_needs_an_alt_text()}
			</p>
		{/if}
	</Dialog.Content>
</Dialog.Root>

{#if previewed?.image}
	<MediaPreview item={previewed} image={previewed.image} onclose={() => (previewed = undefined)} />
{/if}
