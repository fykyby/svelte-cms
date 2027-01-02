<script lang="ts">
	import { m } from '../../paraglide/messages.js';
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
	noun={{ one: m.noun_redirect(), many: m.noun_redirects() }}
	remote={deleteRedirects}
	list={listRedirects}
	{selection}
	{onclose}
>
	{m.their_paths_will_no_longer_lead_anywhere()}
</BulkDialog>
