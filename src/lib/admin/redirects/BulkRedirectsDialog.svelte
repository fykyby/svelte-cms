<script lang="ts">
	import type { RedirectSummary } from '../../core/redirects.js';
	import { deleteRedirects, listRedirects } from '../../remote/admin-redirects.remote.js';
	import BulkDialog from '../bulk/BulkDialog.svelte';
	import type { Selection } from '../bulk/selection.svelte.js';

	interface Props {
		redirects: RedirectSummary[];
		selection: Selection<RedirectSummary>;
		onclose: () => void;
	}

	let { redirects, selection, onclose }: Props = $props();
</script>

<BulkDialog
	action="delete"
	rows={redirects.map(({ id, from }) => ({ id, name: from }))}
	noun={{ one: 'redirect', many: 'redirects' }}
	remote={deleteRedirects}
	list={listRedirects}
	{selection}
	{onclose}
>
	Their paths will no longer lead anywhere else. You can't undo this.
</BulkDialog>
