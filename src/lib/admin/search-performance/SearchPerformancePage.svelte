<script lang="ts">
	import { Alert, Button, Card, Chart, EmptyState, Skeleton, ToggleGroup } from '@fykyby/svelte-ui';
	import ChartLineIcon from '@lucide/svelte/icons/chart-line';
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { SEARCH_PERFORMANCE_PATH } from '../../core/paths.js';
	import {
		GOOGLE_LOGIN_RESULTS,
		groupDays,
		readSearchQuery,
		SEARCH_PERIODS,
		writeSearchQuery,
		type SearchPeriod,
		type SearchRow
	} from '../../core/search-performance.js';
	import {
		getSearchPerformance,
		hasSearchConsole
	} from '../../remote/admin-search-performance.remote.js';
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

	const isAdmin = $derived((await getCurrentUser()).role === 'admin');
	const isConnected = $derived(await hasSearchConsole());
	/** Set when Google sends an admin back. */
	const loginResult = $derived(
		GOOGLE_LOGIN_RESULTS.find((result) => result === page.url.searchParams.get('google'))
	);
	let showsConnection = $state(untrack(() => !!loginResult));
	const query = $derived(readSearchQuery(page.url));
	// Not awaited, as Google can be slow: the page and the chosen period show at once.
	const numbers = $derived(getSearchPerformance(query));
	const report = $derived(numbers.current?.data);
	const problem = $derived(numbers.current?.problem);
	/** How many days a bar of the charts stands for, and what that is called. */
	const BARS: Record<SearchPeriod, { size: number; label: string }> = {
		'7': { size: 1, label: 'per Day' },
		'28': { size: 1, label: 'per Day' },
		'91': { size: 7, label: 'per Week' },
		'364': { size: 28, label: 'per 4 Weeks' }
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
		void goto(SEARCH_PERFORMANCE_PATH + writeSearchQuery(changed), { reset: false });
	}

	function closeConnection() {
		showsConnection = false;
		// Loading the page again would otherwise open it again.
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		if (loginResult) void goto(SEARCH_PERFORMANCE_PATH, { replaceState: true });
		// Another account or site may be connected now.
		if (isConnected) void numbers.refresh();
	}

	const toPage = ({ path }: SearchRow) =>
		path && SEARCH_PERFORMANCE_PATH + writeSearchQuery({ period: query.period, path });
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
		<Button.Root
			variant="ghost"
			href={SEARCH_PERFORMANCE_PATH + writeSearchQuery({ period: query.period })}
		>
			Show the whole site
		</Button.Root>
	{/if}
{/snippet}

{#snippet results()}
	<!-- Leaves room for the dates, which only come with the numbers. -->
	<p class="min-h-10 max-w-prose text-subhead text-muted-foreground">
		How people find {query.path ?? 'the site'} in Google{#if report}, from {toDay(report.from)} to {toDay(
				report.to
			)}{/if}. Google needs a few days to count.
	</p>
	<Toolbar {actions}>
		{#if isAdmin}
			<Button.Root variant="outline" onclick={() => (showsConnection = true)}>
				Google connection
			</Button.Root>
		{/if}
	</Toolbar>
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
					<h2 class="text-headline">Pages with the Most Clicks</h2>
					<SearchTable label="Page" rows={report?.pages} toHref={toPage} />
				</section>
			{/if}
			<section class="grid grid-cols-1 gap-3">
				<h2 class="text-headline">Phrases with the Most Clicks</h2>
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
	{/if}
{/snippet}

<AdminPage title="Search Performance">
	{#if isConnected}
		{@render results()}
	{:else}
		<EmptyState.Root>
			<EmptyState.Icon><ChartLineIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={2}>Google isn't connected</EmptyState.Title>
				<EmptyState.Description>
					With Google Search Console, this page shows how people find the site in Google.
					{isAdmin ? '' : 'An admin can connect it.'}
				</EmptyState.Description>
			</EmptyState.Header>
			{#if isAdmin}
				<EmptyState.Actions>
					<Button.Root onclick={() => (showsConnection = true)}>Connect Google</Button.Root>
				</EmptyState.Actions>
			{/if}
		</EmptyState.Root>
	{/if}
</AdminPage>

{#if showsConnection && isAdmin}
	<SearchConnectionDialog result={loginResult} onclose={closeConnection} />
{/if}
