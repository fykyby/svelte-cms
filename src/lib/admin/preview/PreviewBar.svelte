<script lang="ts">
	import { Banner, Button } from '@fykyby/svelte-ui';
	import ListIcon from '@lucide/svelte/icons/list';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import { goto } from '$app/navigation';
	import { m } from '../../paraglide/messages.js';
	import { getItemNoun } from '../../core/labels.js';
	import { findCollection, type CmsConfig } from '../../core/config.js';
	import { editorPath, itemEditorPath, PAGES_PATH, previewPath } from '../../core/paths.js';
	import type { PagePreview } from '../../core/preview.js';
	import { getItemDraft } from '../../remote/admin-collections.remote.js';
	import ItemPicker from '../collections/ItemPicker.svelte';

	/** Says that this isn't the live site, and leads to the editors of what is shown. */
	let { config, preview }: { config: CmsConfig; preview: PagePreview | null } = $props();

	const item = $derived(preview?.item);
	const collection = $derived(item && findCollection(config, item.collection));
	const noun = $derived(collection && getItemNoun(collection));

	let choosing = $state(false);
	/** Why the item that was chosen can't be shown. */
	let problem = $state<string>();

	async function show(id: string | undefined) {
		problem = undefined;
		if (id === undefined || id === item?.id) return;
		try {
			const { preview: target } = await getItemDraft(id);
			if ('problem' in target) problem = target.problem;
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
			else await goto(previewPath(target.path));
		} catch {
			problem = m.it_could_not_be_loaded();
		}
	}
</script>

{#snippet edit(label: string, href: string)}
	<Button.Root {href} size="sm" variant="outline">
		<PencilIcon data-icon="inline-start" />
		{label}
	</Button.Root>
{/snippet}

<!-- It can be closed to see what the site has at the bottom of the window. -->
<div class="w-full">
	<Banner.Root
		variant="floating"
		role="region"
		aria-label={m.preview()}
		title={m.preview()}
		class="pointer-events-auto shadow-lg"
		dismissible
		dismissLabel={m.hide_the_preview_bar()}
	>
		{m.includes_all_saved_drafts()}
		<span role="status">
			{#if problem}
				<span class="block text-destructive-text">
					{m.cant_be_shown_problem({ noun: noun ?? '', problem })}
				</span>
			{/if}
		</span>
		{#snippet actions()}
			{#if item}
				<Button.Root size="sm" variant="outline" onclick={() => (choosing = true)}>
					<ListIcon data-icon="inline-start" />
					{m.show_another({ noun: noun ?? '' })}
				</Button.Root>
				{@render edit(
					m.edit_item_noun({ noun: noun ?? '' }),
					itemEditorPath(item.collection, item.id)
				)}
			{/if}
			{#if preview}
				{@render edit(m.edit_page(), editorPath(preview.page, { search: '', page: 1 }))}
			{:else}
				<Button.Root href={PAGES_PATH} size="sm" variant="outline">{m.all_pages()}</Button.Root>
			{/if}
		{/snippet}
	</Banner.Root>
</div>

{#if choosing && item && collection}
	<ItemPicker
		{collection}
		current={[item.id]}
		onselect={([id]: string[]) => show(id)}
		onclose={() => (choosing = false)}
	/>
{/if}
