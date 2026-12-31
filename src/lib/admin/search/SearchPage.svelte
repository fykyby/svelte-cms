<script lang="ts">
	import { Alert, Button, Card, Chart, Skeleton, ToggleGroup } from '@fykyby/svelte-ui';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { SEARCH_PATH } from '../../core/paths.js';
	import {
		groupDays,
		readSearchQuery,
		SEARCH_PERIODS,
		writeSearchQuery,
		type SearchPeriod,
		type SearchRow
	} from '../../core/search-performance.js';
	import { getSearchPerformance } from '../../remote/admin-search.remote.js';
	import { getCurrentUser } from '../../remote/auth.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import Toolbar from '../Toolbar.svelte';
	import { formatDay } from './format-numbers.js';
	import FadeWhileLoading from './FadeWhileLoading.svelte';
	import IndexStatus from './IndexStatus.svelte';
	import SearchNumbers from './SearchNumbers.svelte';
	import SearchConnectionDialog from './SearchConnectionDialog.svelte';
	import SearchTable from './SearchTable.svelte';
	import SitemapStatus from './SitemapStatus.svelte';

	let showsConnection = $state(false);
	const user = $derived(await getCurrentUser());
	const query = $derived(readSearchQuery(page.url));
	// Not awaited, as Google can be slow: the page and the chosen period show at once.
	const numbers = $derived(getSearchPerformance(query));
	const report = $derived(numbers.current?.data);
	const problem = $derived(numbers.current?.problem);
	/** How many days a bar of the charts stands for, and what that is called. */
	const BARS: Record<SearchPeriod, { size: number; label: string }> = {
		'7': { size: 1, label: 'per day' },
		'28': { size: 1, label: 'per day' },
		'91': { size: 7, label: 'per week' },
		'364': { size: 28, label: 'per 4 weeks' }
	};
	const bars = $derived(BARS[query.period]);
	const days = $derived(groupDays(report?.days ?? [], bars.size));
	/** There is only room for some of the dates. */
	const labelled = $derived(
		new Set(
			days.filter((_, index) => index % Math.ceil(days.length / 4) === 0).map(({ date }) => date)
		)
	);
	const toDay = (date: string) =>
		new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
			dateStyle: 'long',
			timeZone: 'UTC'
		});

	function choose(period: string) {
		const changed = { ...query, period: period as SearchPeriod };
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(SEARCH_PATH + writeSearchQuery(changed), { reset: false });
	}

	function closeConnection() {
		showsConnection = false;
		// Another account or site may be connected now.
		void numbers.refresh();
	}

	const toPage = ({ path }: SearchRow) =>
		path && SEARCH_PATH + writeSearchQuery({ period: query.period, path });
</script>

{#snippet actions()}
	<ToggleGroup.Root
		type="single"
		required
		aria-label="Period"
		bind:value={() => query.period, (period) => choose(period)}
	>
		{#each Object.entries(SEARCH_PERIODS) as [value, label] (value)}
			<ToggleGroup.Item {value}>{label}</ToggleGroup.Item>
		{/each}
	</ToggleGroup.Root>
	{#if query.path}
		<Button.Root variant="ghost" href={SEARCH_PATH + writeSearchQuery({ period: query.period })}>
			Show the whole site
		</Button.Root>
	{/if}
{/snippet}

<AdminPage title="Search performance">
	<!-- Leaves room for the dates, which only come with the numbers. -->
	<p class="min-h-10 max-w-prose text-subhead text-muted-foreground">
		How people find {query.path ?? 'the site'} in Google{#if report}, from {toDay(report.from)} to {toDay(
				report.to
			)}{/if}. Google needs a few days to count.
	</p>
	<Toolbar {actions} />
	<p class="sr-only" role="status">
		{report || problem || numbers.error ? '' : 'Loading the numbers…'}
	</p>
	{#if numbers.error}
		<Alert.Root variant="destructive" role="alert">
			<Alert.Title>The numbers couldn't be loaded</Alert.Title>
		</Alert.Root>
	{:else if problem === undefined}
		<div class="@container grid grid-cols-1 gap-6">
			<SearchNumbers {report} period={query.period} />
			<div class="grid grid-cols-1 gap-4 @3xl:grid-cols-2">
				{#each [{ key: 'clicks', label: 'Clicks' }, { key: 'impressions', label: 'Impressions' }] as series (series.key)}
					<Card.Root>
						<Card.Header><Card.Title>{series.label} {bars.label}</Card.Title></Card.Header>
						<Card.Content>
							<FadeWhileLoading value={report}>
								<Chart.Root
									type="bar"
									data={days}
									x="date"
									series={[series]}
									yAxis
									formatX={(date: string) => (labelled.has(date) ? formatDay(date) : '')}
									formatLabel={formatDay}
									formatValue={(value: number) => value.toLocaleString()}
								/>
								{#snippet placeholder()}
									<Skeleton.Root class="h-64 w-full" />
								{/snippet}
							</FadeWhileLoading>
						</Card.Content>
					</Card.Root>
				{/each}
			</div>
			{#if query.path}
				{#key query.path}<IndexStatus path={query.path} />{/key}
			{:else}
				<section class="grid grid-cols-1 gap-3">
					<h2 class="text-headline">Pages with the most clicks</h2>
					<SearchTable label="Page" rows={report?.pages} toHref={toPage} />
				</section>
			{/if}
			<section class="grid grid-cols-1 gap-3">
				<h2 class="text-headline">Phrases with the most clicks</h2>
				<p class="text-subhead text-muted-foreground">
					Google leaves out phrases that few people search for, so these add up to less.
				</p>
				<SearchTable label="Phrase" rows={report?.phrases} />
			</section>
			{#if !query.path}<SitemapStatus />{/if}
		</div>
	{:else}
		<Alert.Root variant="destructive" role="alert">
			<Alert.Title>Google sent no numbers</Alert.Title>
			<Alert.Description>{problem}</Alert.Description>
		</Alert.Root>
		{#if user.role === 'admin'}
			<div>
				<Button.Root variant="outline" onclick={() => (showsConnection = true)}>
					Check the connection
				</Button.Root>
			</div>
		{/if}
	{/if}
</AdminPage>

{#if showsConnection}<SearchConnectionDialog onclose={closeConnection} />{/if}
