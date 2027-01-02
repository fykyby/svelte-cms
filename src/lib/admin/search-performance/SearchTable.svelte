<script lang="ts">
	import { Link, Skeleton, Table } from '@fykyby/svelte-ui';
	import { showNumber } from '../../core/admin-numbers.js';
	import { m } from '../../paraglide/messages.js';
	import type { SearchRow } from '../../core/search-performance.js';
	import FadeWhileLoading from './FadeWhileLoading.svelte';
	import { formatPosition, formatRate } from './format-numbers.js';

	interface Props {
		/** What the rows are, such as `Page`. */
		label: string;
		/** Undefined while they load. */
		rows?: SearchRow[];
		/** Where a row leads. */
		toHref?: (row: SearchRow) => string | undefined;
	}

	/** The pages or phrases with the most clicks. */
	let { label, rows, toHref }: Props = $props();
</script>

<FadeWhileLoading value={rows}>
	{#snippet placeholder()}
		<!-- About as high as a table with one row, so that it only grows. -->
		<Skeleton.Root class="h-20 rounded-panel" />
	{/snippet}
	{#snippet children(rows: SearchRow[])}
		{#if rows.length}
			<div class="overflow-hidden rounded-panel border">
				<Table.Root>
					<Table.Header>
						<Table.Row>
							<Table.Head>{label}</Table.Head>
							<Table.Head class="text-right">{m.clicks()}</Table.Head>
							<Table.Head class="text-right">{m.impressions()}</Table.Head>
							<Table.Head class="text-right max-sm:hidden">{m.click_rate_short()}</Table.Head>
							<Table.Head class="text-right max-sm:hidden">{m.position()}</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each rows as row (row.label)}
							{const href = $derived(toHref?.(row))}
							<Table.Row>
								<!-- `max-w-0` lets a long text be cut off instead of widening the table. -->
								<Table.Cell class="w-full max-w-0">
									{#if href}
										<Link.Root {href} variant="subtle" class="block truncate" title={row.label}>
											{row.label}
										</Link.Root>
									{:else}
										<div class="truncate" title={row.label}>{row.label}</div>
									{/if}
								</Table.Cell>
								<Table.Cell class="text-right tabular-nums">
									{showNumber(row.clicks)}
								</Table.Cell>
								<Table.Cell class="text-right tabular-nums">
									{showNumber(row.impressions)}
								</Table.Cell>
								<Table.Cell class="text-right tabular-nums max-sm:hidden">
									{formatRate(row)}
								</Table.Cell>
								<Table.Cell class="text-right tabular-nums max-sm:hidden">
									{formatPosition(row)}
								</Table.Cell>
							</Table.Row>
						{/each}
					</Table.Body>
				</Table.Root>
			</div>
		{:else}
			<p class="text-subhead text-muted-foreground">{m.none_in_this_time()}</p>
		{/if}
	{/snippet}
</FadeWhileLoading>
