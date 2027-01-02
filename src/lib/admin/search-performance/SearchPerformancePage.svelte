<script lang="ts">
	import { Alert, Button, EmptyState, ToggleGroup } from '@fykyby/svelte-ui';
	import ChartLineIcon from '@lucide/svelte/icons/chart-line';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
	import { SEARCH_PERFORMANCE_PATH } from '../../core/paths.js';
	import {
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
	import { getAccess } from '../access.js';
	import AdminPage from '../AdminPage.svelte';
	import Toolbar from '../Toolbar.svelte';
	import IndexStatus from './IndexStatus.svelte';
	import SearchChart from './SearchChart.svelte';
	import SearchNumbers from './SearchNumbers.svelte';
	import SearchConnectionDialog from './SearchConnectionDialog.svelte';
	import SearchTable from './SearchTable.svelte';
	import SitemapStatus from './SitemapStatus.svelte';

	const access = getAccess();
	const canConnect = $derived(access.can('seo-settings.edit'));
	const isConnected = $derived(await hasSearchConsole());
	let showsConnection = $state(false);
	const query = $derived(readSearchQuery(page.url));
	// Not awaited, as Google can be slow: the page and the chosen period show at once.
	const numbers = $derived(getSearchPerformance(query));
	const report = $derived(numbers.current?.data);
	const problem = $derived(numbers.current?.problem);

	function choose(period: string) {
		const changed = { ...query, period: period as SearchPeriod };
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(SEARCH_PERFORMANCE_PATH + writeSearchQuery(changed), { reset: false });
	}

	function closeConnection() {
		showsConnection = false;
		// The site may have been verified again.
		if (isConnected) void numbers.refresh();
	}

	const toPage = ({ path }: SearchRow) =>
		path && SEARCH_PERFORMANCE_PATH + writeSearchQuery({ period: query.period, path });

	function describePeriod(path: string | undefined, report?: { from: string; to: string }): string {
		if (!report) return path ? m.how_people_find_path({ path }) : m.how_people_find_the_site();
		const { from, to } = report;
		return path
			? m.how_people_find_path_between({ path, from, to })
			: m.how_people_find_the_site_between({ from, to });
	}
</script>

{#snippet actions()}
	<ToggleGroup.Root
		type="single"
		required
		aria-label={m.period()}
		bind:value={() => query.period, (period) => choose(period)}
	>
		{#each Object.entries(SEARCH_PERIODS) as [value, label] (value)}
			<ToggleGroup.Item {value}>{label()}</ToggleGroup.Item>
		{/each}
	</ToggleGroup.Root>
	{#if query.path}
		<Button.Root
			variant="ghost"
			href={SEARCH_PERFORMANCE_PATH + writeSearchQuery({ period: query.period })}
		>
			{m.show_the_whole_site()}
		</Button.Root>
	{/if}
{/snippet}

{#snippet results()}
	<!-- Leaves room for the dates, which only come with the numbers. -->
	<p class="min-h-10 max-w-prose text-subhead text-muted-foreground">
		{describePeriod(query.path, report)}
		{m.google_needs_a_few_days()}
	</p>
	<Toolbar {actions}>
		{#if canConnect}
			<Button.Root variant="outline" onclick={() => (showsConnection = true)}>
				{m.google_connection()}
			</Button.Root>
		{/if}
	</Toolbar>
	<p class="sr-only" role="status">
		{report || problem || numbers.error ? '' : m.loading_the_numbers()}
	</p>
	{#if numbers.error}
		<Alert.Root variant="destructive" role="alert">
			<Alert.Title>{m.the_numbers_couldnt_be_loaded()}</Alert.Title>
		</Alert.Root>
	{:else if problem === undefined}
		<div class="@container grid grid-cols-1 gap-6">
			<SearchNumbers {report} period={query.period} />
			<div class="grid grid-cols-1 gap-4 @3xl:grid-cols-2">
				<SearchChart {report} period={query.period} show="clicks" />
				<SearchChart {report} period={query.period} show="impressions" />
			</div>
			{#if query.path}
				{#key query.path}<IndexStatus path={query.path} />{/key}
			{:else}
				<section class="grid grid-cols-1 gap-3">
					<h2 class="text-headline">{m.pages_with_the_most_clicks()}</h2>
					<SearchTable label={m.page()} rows={report?.pages} toHref={toPage} />
				</section>
			{/if}
			<section class="grid grid-cols-1 gap-3">
				<h2 class="text-headline">{m.phrases_with_the_most_clicks()}</h2>
				<p class="text-subhead text-muted-foreground">
					{m.google_leaves_out_phrases_that_few_people()}
				</p>
				<SearchTable label={m.phrase()} rows={report?.phrases} />
			</section>
			{#if !query.path}<SitemapStatus />{/if}
		</div>
	{:else}
		<Alert.Root variant="destructive" role="alert">
			<Alert.Title>{m.google_sent_no_numbers()}</Alert.Title>
			<Alert.Description>{problem}</Alert.Description>
		</Alert.Root>
	{/if}
{/snippet}

<AdminPage title={m.search_performance()}>
	{#if isConnected}
		{@render results()}
	{:else}
		<EmptyState.Root>
			<EmptyState.Icon><ChartLineIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={2}>{m.google_isnt_connected()}</EmptyState.Title>
				<EmptyState.Description>
					{m.this_page_shows_how_people_find()}
					{canConnect ? '' : m.an_admin_can_connect_it()}
				</EmptyState.Description>
			</EmptyState.Header>
			{#if canConnect}
				<EmptyState.Actions>
					<Button.Root onclick={() => (showsConnection = true)}>{m.connect_google()}</Button.Root>
				</EmptyState.Actions>
			{/if}
		</EmptyState.Root>
	{/if}
</AdminPage>

{#if showsConnection && canConnect}
	<SearchConnectionDialog onclose={closeConnection} />
{/if}
