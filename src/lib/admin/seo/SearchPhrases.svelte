<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import type { Snippet } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import { INTENTS, type FocusTarget, type SearchFocus } from '../../core/search-focus.js';
	import { findCollection } from '../../core/config.js';
	import { getAccess } from '../access.js';
	import { getEditedItem } from '../collections/edited-item.js';
	import { getConfig } from '../config-context.js';
	import FocusDialog from './FocusDialog.svelte';

	interface Props {
		target: FocusTarget;
		focus: SearchFocus;
		/** More about them, such as where the main phrase is. */
		children?: Snippet;
	}

	/** What a page or an item should be found for, with a button to change it. */
	let { target, focus, children }: Props = $props();

	const config = getConfig();
	const access = getAccess();
	const edited = getEditedItem();
	const canEdit = $derived.by(() => {
		if (target.kind === 'page') return access.can('pages.edit');
		const collection = edited && findCollection(config, edited.collection);
		return !!collection && access.canUseItems(collection, 'edit');
	});

	let editing = $state(false);
</script>

<section class="grid grid-cols-1 gap-3">
	<div class="flex items-center justify-between gap-3">
		<h3 class="text-headline">{m.search_phrases()}</h3>
		{#if canEdit}
			<Button.Root variant="outline" size="sm" onclick={() => (editing = true)}>
				{focus.phrase ? m.edit() : m.add()}
			</Button.Root>
		{/if}
	</div>
	{#if focus.phrase}
		<p class="font-medium break-words">{focus.phrase}</p>
	{:else}
		<p class="text-muted-foreground">
			{m.say_what_people_should_find_this_for({ kind: target.kind })}
		</p>
	{/if}
	{#if focus.more.length}
		<p class="text-footnote break-words text-muted-foreground">
			{m.also_phrases({ phrases: focus.more.join(', ') })}
		</p>
	{/if}
	{#if focus.intent}
		<p class="text-footnote text-muted-foreground">
			{m.people_want_to({ intents: INTENTS[focus.intent]() })}
		</p>
	{/if}
	{@render children?.()}
</section>

{#if editing}
	<FocusDialog {target} current={focus} onclose={() => (editing = false)} />
{/if}
