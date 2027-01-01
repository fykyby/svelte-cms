<script lang="ts">
	import { Alert, Button, Card } from '@fykyby/svelte-ui';
	import { SEARCH_PERFORMANCE_PATH } from '../../core/paths.js';
	import { writeSearchQuery, type SearchRow } from '../../core/search-performance.js';
	import { getSearchPerformance } from '../../remote/admin-search-performance.remote.js';
	import SearchChart from '../search-performance/SearchChart.svelte';
	import SearchNumbers from '../search-performance/SearchNumbers.svelte';
	import SearchTable from '../search-performance/SearchTable.svelte';

	/** How people find the site in Google, or where admins connect it. */
	let { isConnected }: { isConnected: boolean } = $props();

	const period = '28';
	const MAX_ROWS = 5;
	// Not awaited, as Google can be slow.
	const numbers = $derived(isConnected ? getSearchPerformance({ period }) : undefined);
	const report = $derived(numbers?.current?.data);
	const problem = $derived(
		numbers?.error ? "The numbers couldn't be loaded" : numbers?.current?.problem
	);
	const toPage = ({ path }: SearchRow) =>
		path && SEARCH_PERFORMANCE_PATH + writeSearchQuery({ period, path });
</script>

{#if !isConnected}
	<Card.Root>
		<Card.Header>
			<Card.Title level={2}>Visits from Google</Card.Title>
			<Card.Description>
				Connect Google Search Console to see how many people find the site, and what they search
				for.
			</Card.Description>
			<Card.Action>
				<Button.Root href={SEARCH_PERFORMANCE_PATH} variant="outline" size="sm">Set up</Button.Root>
			</Card.Action>
		</Card.Header>
	</Card.Root>
{:else}
	<section class="grid grid-cols-1 gap-6" aria-labelledby="dashboard-search">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div class="grid gap-2">
				<h2 id="dashboard-search" class="text-headline">Visits from Google</h2>
				<p class="text-subhead text-muted-foreground">
					The last 28 days with final numbers. Other visits aren't counted.
				</p>
			</div>
			<Button.Root href={SEARCH_PERFORMANCE_PATH} variant="outline" size="sm">
				Open performance
			</Button.Root>
		</div>
		<p class="sr-only" role="status">{report || problem ? '' : 'Loading the numbers…'}</p>
		{#if problem}
			<Alert.Root variant="destructive" role="alert">
				<Alert.Title>{problem}</Alert.Title>
			</Alert.Root>
		{:else}
			<SearchNumbers {report} {period} gap="gap-6" />
			<div class="grid grid-cols-1 gap-6 @3xl:grid-cols-2">
				<SearchChart {report} {period} show="clicks" />
				<SearchChart {report} {period} show="impressions" />
				<div class="grid grid-cols-1 content-start gap-3">
					<h3 class="text-headline">Top Pages</h3>
					<SearchTable label="Page" rows={report?.pages.slice(0, MAX_ROWS)} toHref={toPage} />
				</div>
				<div class="grid grid-cols-1 content-start gap-3">
					<h3 class="text-headline">Top Phrases</h3>
					<SearchTable label="Phrase" rows={report?.phrases.slice(0, MAX_ROWS)} />
				</div>
			</div>
		{/if}
	</section>
{/if}
