<script lang="ts">
	import { Alert, Link, Spinner } from '@fykyby/svelte-ui';
	import { SEARCH_PERFORMANCE_PATH } from '../../core/paths.js';
	import { writeSearchQuery } from '../../core/search-performance.js';
	import { getSearchPerformance } from '../../remote/admin-search-performance.remote.js';
	import IndexStatus from './IndexStatus.svelte';
	import SearchNumbers from './SearchNumbers.svelte';
	import SearchTable from './SearchTable.svelte';

	/** How people find one live page in Google. */
	let { path }: { path: string } = $props();

	const period = '28';
	// Not awaited, as Google can be slow.
	const report = $derived(getSearchPerformance({ period, path }));
</script>

<IndexStatus {path} />
{#if report.error}
	<p class="text-subhead text-destructive-text" role="alert">The numbers couldn't be loaded.</p>
{:else if !report.current}
	<p class="flex items-center gap-2 text-subhead text-muted-foreground" role="status">
		<Spinner.Root label="" /> Loading the numbers…
	</p>
{:else if report.current.data}
	<div class="@container grid grid-cols-1 gap-4">
		<SearchNumbers report={report.current.data} {period} />
		<SearchTable label="Phrase" rows={report.current.data.phrases.slice(0, 10)} />
	</div>
	<p class="text-subhead text-muted-foreground">
		These are the last 28 days with final numbers.
		<Link.Root href={SEARCH_PERFORMANCE_PATH + writeSearchQuery({ period, path })}>
			More in Search Performance
		</Link.Root>
	</p>
{:else}
	<Alert.Root variant="destructive" role="alert">
		<Alert.Title>{report.current.problem}</Alert.Title>
	</Alert.Root>
{/if}
