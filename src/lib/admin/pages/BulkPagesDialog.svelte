<script lang="ts">
	import type { PageSummary } from '../../core/page-settings.js';
	import { describeUsage } from '../../core/usage.js';
	import {
		deletePages,
		getPageUsage,
		listPages,
		publishPages,
		unpublishPages
	} from '../../remote/admin-pages.remote.js';
	import type { BulkAction } from '../bulk/bulk-action.js';
	import BulkDialog from '../bulk/BulkDialog.svelte';
	import type { Selection } from '../bulk/selection.svelte.js';

	interface Props {
		action: BulkAction;
		pages: PageSummary[];
		selection: Selection<PageSummary>;
		onclose: () => void;
	}

	let { action, pages, selection, onclose }: Props = $props();

	const REMOTES = { publish: publishPages, unpublish: unpublishPages, delete: deletePages };

	const places = $derived(
		action === 'delete' ? describeUsage(await getPageUsage(pages.map(({ id }) => id))) : ''
	);
	const hasCollection = $derived(pages.some(({ collection }) => collection));
</script>

<BulkDialog
	{action}
	rows={pages.map(({ id, path }) => ({ id, name: path }))}
	noun={{ one: 'page', many: 'pages' }}
	remote={REMOTES[action]}
	list={listPages}
	{selection}
	{onclose}
>
	{#if action === 'publish'}
		Everyone will be able to open them. For those that are live, the saved draft takes the place of
		what visitors see now.
	{:else if action === 'unpublish'}
		Visitors can't open them until you publish them again{hasCollection
			? ', nor the items of a collection that one of them shows'
			: ''}. Your saved drafts stay.
	{:else}
		The pages and their content are removed. You can't undo this.
		{#if hasCollection}
			The items of a collection stay, but visitors can no longer open them without its page.
		{/if}
		{#if places}
			The links to them in {places} will stop working at once.
		{/if}
	{/if}
</BulkDialog>
