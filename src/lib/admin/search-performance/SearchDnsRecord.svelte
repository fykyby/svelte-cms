<script lang="ts">
	import { Alert, Code, CopyButton, Spinner, Table } from '@fykyby/svelte-ui';
	import MarkedText from '../MarkedText.svelte';
	import { m } from '../../paraglide/messages.js';
	import { getSearchDnsRecord } from '../../remote/admin-search-performance.remote.js';

	/** How to add the DNS record that Google looks for, before it can verify a whole domain. */

	// Not awaited, so that the dialog opens at once.
	const record = getSearchDnsRecord();
	const data = $derived(record.current?.data);
	const problem = $derived(
		record.error ? m.google_couldnt_be_asked_for_the_dns() : record.current?.problem
	);
</script>

{#if data}
	<p class="text-muted-foreground">
		<MarkedText text={m.dns_is_the_public_list({ domain: data.domain })}>
			{#snippet children(part: string)}<Code.Root>{part}</Code.Root>{/snippet}
		</MarkedText>
	</p>
	<ol class="grid list-decimal grid-cols-1 gap-6 pl-5 marker:text-muted-foreground">
		<li>
			<h3 class="font-medium">{m.open_the_dns_settings()}</h3>
			<p class="mt-1 text-muted-foreground">
				{m.log_in_where_the_dns_of_is({ domain: data.domain })}
			</p>
		</li>
		<li class="min-w-0">
			<h3 class="font-medium">{m.add_this_record()}</h3>
			<p class="mt-1 mb-3 text-muted-foreground">
				{m.add_it_as_a_new_one_dont()}
			</p>
			<div class="overflow-hidden rounded-panel border">
				<Table.Root>
					<Table.Body>
						<Table.Row>
							<Table.Head scope="row">{m.type()}</Table.Head>
							<Table.Cell class="w-full">TXT</Table.Cell>
						</Table.Row>
						<Table.Row>
							<Table.Head scope="row">{m.name()}</Table.Head>
							<Table.Cell class="whitespace-normal">
								@
								<p class="text-muted-foreground">
									{m.also_called_host_some_providers_want_it({ domain: data.domain })}
								</p>
							</Table.Cell>
						</Table.Row>
						<Table.Row>
							<Table.Head scope="row">{m.value()}</Table.Head>
							<Table.Cell class="whitespace-normal">
								<div class="flex items-center justify-between gap-3">
									<span class="min-w-0 break-all">{data.value}</span>
									<CopyButton.Root value={data.value} size="icon-sm" />
								</div>
							</Table.Cell>
						</Table.Row>
						<Table.Row>
							<Table.Head scope="row">TTL</Table.Head>
							<Table.Cell class="whitespace-normal">{m.leave_it_as_it_is()}</Table.Cell>
						</Table.Row>
					</Table.Body>
				</Table.Root>
			</div>
		</li>
		<li>
			<h3 class="font-medium">{m.wait_and_verify()}</h3>
			<p class="mt-1 text-muted-foreground">
				{m.wait_a_few_minutes_and_choose_verify()}
			</p>
		</li>
	</ol>
{:else if problem}
	<Alert.Root variant="destructive" role="alert">
		<Alert.Title>{problem}</Alert.Title>
	</Alert.Root>
{:else}
	<p class="flex items-center gap-2 text-muted-foreground">
		<Spinner.Root label="" />
		{m.asking_google_for_the_dns_record()}
	</p>
{/if}
