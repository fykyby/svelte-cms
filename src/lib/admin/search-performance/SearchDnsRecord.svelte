<script lang="ts">
	import { Alert, Code, CopyButton, Spinner, Table } from '@fykyby/svelte-ui';
	import { getSearchDnsRecord } from '../../remote/admin-search-performance.remote.js';

	/** How to add the DNS record that Google looks for, before it can verify a whole domain. */

	// Not awaited, so that the dialog opens at once.
	const record = getSearchDnsRecord();
	const data = $derived(record.current?.data);
	const problem = $derived(
		record.error ? "Google couldn't be asked for the DNS record" : record.current?.problem
	);
</script>

{#if data}
	<p class="text-muted-foreground">
		DNS is the public list of settings of a domain. Only its owner can change it, so a text from
		Google in it proves that {data.domain} is yours. You need this because the app asks for the numbers
		of the whole domain. For those of one address, remove the environment variable <Code.Root>
			SEARCH_CONSOLE_PROPERTY
		</Code.Root> and restart the app: the CMS then verifies the site without DNS.
	</p>
	<ol class="grid list-decimal grid-cols-1 gap-6 pl-5 marker:text-muted-foreground">
		<li>
			<h3 class="font-medium">Open the DNS Settings</h3>
			<p class="mt-1 text-muted-foreground">
				Log in where the DNS of {data.domain} is managed. That is usually the company that you bought
				the domain from, or a service like Cloudflare if the domain uses one. Look for a page called DNS,
				DNS records or Zone editor.
			</p>
		</li>
		<li class="min-w-0">
			<h3 class="font-medium">Add This Record</h3>
			<p class="mt-1 mb-3 text-muted-foreground">
				Add it as a new one. Don't change the records that are there, as emails may depend on them.
			</p>
			<div class="overflow-hidden rounded-panel border">
				<Table.Root>
					<Table.Body>
						<Table.Row>
							<Table.Head scope="row">Type</Table.Head>
							<Table.Cell class="w-full">TXT</Table.Cell>
						</Table.Row>
						<Table.Row>
							<Table.Head scope="row">Name</Table.Head>
							<Table.Cell class="whitespace-normal">
								@
								<p class="text-muted-foreground">
									Also called host. Some providers want it empty, or {data.domain}.
								</p>
							</Table.Cell>
						</Table.Row>
						<Table.Row>
							<Table.Head scope="row">Value</Table.Head>
							<Table.Cell class="whitespace-normal">
								<div class="flex items-center justify-between gap-3">
									<span class="min-w-0 break-all">{data.value}</span>
									<CopyButton.Root value={data.value} size="icon-sm" />
								</div>
							</Table.Cell>
						</Table.Row>
						<Table.Row>
							<Table.Head scope="row">TTL</Table.Head>
							<Table.Cell class="whitespace-normal">Leave it as it is</Table.Cell>
						</Table.Row>
					</Table.Body>
				</Table.Root>
			</div>
		</li>
		<li>
			<h3 class="font-medium">Wait, and Verify</h3>
			<p class="mt-1 text-muted-foreground">
				Wait a few minutes, and choose Verify this domain. If Google doesn't find the record yet,
				try again later: with some providers, it takes up to a day. Keep the record afterwards, or
				Google takes the access away.
			</p>
		</li>
	</ol>
{:else if problem}
	<Alert.Root variant="destructive" role="alert">
		<Alert.Title>{problem}</Alert.Title>
	</Alert.Root>
{:else}
	<p class="flex items-center gap-2 text-muted-foreground">
		<Spinner.Root label="" /> Asking Google for the DNS record…
	</p>
{/if}
