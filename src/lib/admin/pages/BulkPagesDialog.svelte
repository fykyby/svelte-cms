<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import type { PageSummary } from '../../core/page-settings.js';
	import { describeUsage } from '../../core/usage.js';
	import {
		deletePages,
		getPageUsage,
		hidePages,
		listPages,
		publishPages,
		showPages,
		unpublishPages
	} from '../../remote/admin-pages.remote.js';
	import type { BulkAction, SearchAction } from '../bulk/bulk-action.js';
	import BulkDialog from '../bulk/BulkDialog.svelte';
	import type { Selection } from '../bulk/selection.svelte.js';

	interface Props {
		action: BulkAction | SearchAction;
		pages: PageSummary[];
		selection: Selection<PageSummary>;
		onclose: () => void;
	}

	let { action, pages, selection, onclose }: Props = $props();

	const REMOTES = {
		publish: publishPages,
		unpublish: unpublishPages,
		show: showPages,
		hide: hidePages,
		delete: deletePages
	};

	const places = $derived(
		action === 'delete' ? describeUsage(await getPageUsage(pages.map(({ id }) => id))) : ''
	);
	const hasCollection = $derived(pages.some(({ collection }) => collection));
</script>

<BulkDialog
	{action}
	rows={pages.map(({ id, path }) => ({ id, name: path }))}
	noun={{ one: m.noun_page(), many: m.noun_pages() }}
	remote={REMOTES[action]}
	list={listPages}
	{selection}
	{onclose}
>
	{#if action === 'publish'}
		{m.everyone_will_be_able_to_open_them()}
	{:else if action === 'unpublish'}
		{hasCollection ? m.visitors_cant_open_pages_or_items() : m.visitors_cant_open_pages()}
	{:else if action === 'show' || action === 'hide'}
		{m.like_the_title_this_changes_the_drafts()}
		{#if hasCollection}
			{m.the_page_of_a_collection_stands_for()}
		{/if}
	{:else}
		{m.the_pages_and_their_content_are_removed()}
		{#if hasCollection}
			{m.the_items_of_a_collection_stay_but()}
		{/if}
		{#if places}
			{m.the_links_to_them_in_will_stop({ places })}
		{/if}
	{/if}
</BulkDialog>
