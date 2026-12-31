<script lang="ts">
	import { Banner, Button } from '@fykyby/svelte-ui';
	import ListIcon from '@lucide/svelte/icons/list';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import SpellCheckIcon from '@lucide/svelte/icons/spell-check';
	import { goto } from '$app/navigation';
	import { findCollection, type CmsConfig } from '../../core/config.js';
	import { ADMIN_PATH, editorPath, itemEditorPath, previewPath } from '../../core/paths.js';
	import type { PagePreview } from '../../core/preview.js';
	import { getItemDraft } from '../../remote/admin-collections.remote.js';
	import ItemPicker from '../collections/ItemPicker.svelte';

	/** Says that this isn't the live site, and leads to the editors of what is shown. */
	let {
		config,
		preview,
		checking = $bindable()
	}: {
		config: CmsConfig;
		preview: PagePreview | null;
		/** Whether the check of the text is open. */
		checking: boolean;
	} = $props();

	const item = $derived(preview?.item);
	const collection = $derived(item && findCollection(config, item.collection));
	const noun = $derived(collection?.itemLabel.toLowerCase());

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
			problem = 'It could not be loaded';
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
		aria-label="Preview"
		title="Preview"
		class="pointer-events-auto shadow-lg"
		dismissible
		dismissLabel="Hide the preview bar"
	>
		Includes all saved drafts, also those of other pages.
		<span role="status">
			{#if problem}
				<span class="block text-destructive-text">The {noun} can't be shown. {problem}.</span>
			{/if}
		</span>
		{#snippet actions()}
			{#if item}
				<Button.Root size="sm" variant="outline" onclick={() => (choosing = true)}>
					<ListIcon data-icon="inline-start" /> Show another {noun}
				</Button.Root>
				{@render edit(`Edit ${noun}`, itemEditorPath(item.collection, item.id))}
			{/if}
			{#if preview}
				<Button.Root
					size="sm"
					variant="outline"
					aria-pressed={checking}
					onclick={() => (checking = !checking)}
				>
					<SpellCheckIcon data-icon="inline-start" /> Check text
				</Button.Root>
				{@render edit('Edit page', editorPath(preview.page, { search: '', page: 1 }))}
			{:else}
				<Button.Root href={ADMIN_PATH} size="sm" variant="outline">All pages</Button.Root>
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
