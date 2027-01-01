<script lang="ts">
	import { Alert, CodeBlock, Spinner } from '@fykyby/svelte-ui';
	import { getSearchDnsRecord } from '../../remote/admin-search-performance.remote.js';

	/** What to add to the DNS of a whole domain, before Google can verify it. */

	// Not awaited, so that the dialog opens at once.
	const record = getSearchDnsRecord();
	const data = $derived(record.current?.data);
	const problem = $derived(
		record.error ? "Google couldn't be asked for the DNS record" : record.current?.problem
	);
</script>

{#if data}
	<div class="grid grid-cols-1 gap-3">
		<p class="text-muted-foreground">
			Where the DNS of {data.domain} is managed, add a record of the type TXT. Its name is @, or
			{data.domain} with some providers. Keep the records that are already there. This is its value:
		</p>
		<CodeBlock.Root code={data.value} />
		<p class="text-muted-foreground">
			Wait a few minutes, and then verify the domain. The record has to stay there, or Google takes
			the access away.
		</p>
	</div>
{:else if problem}
	<Alert.Root variant="destructive" role="alert">
		<Alert.Title>{problem}</Alert.Title>
	</Alert.Root>
{:else}
	<p class="flex items-center gap-2 text-muted-foreground">
		<Spinner.Root label="" /> Asking Google for the DNS record…
	</p>
{/if}
