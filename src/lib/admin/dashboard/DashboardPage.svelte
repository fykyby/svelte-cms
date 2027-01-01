<script lang="ts">
	import { getContentOverview } from '../../remote/admin-dashboard.remote.js';
	import { hasSearchConsole } from '../../remote/admin-search-performance.remote.js';
	import { getCurrentUser } from '../../remote/auth.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import ContentCard from './ContentCard.svelte';
	import DashboardActions from './DashboardActions.svelte';
	import LatestCard from './LatestCard.svelte';
	import LaunchCard from './LaunchCard.svelte';
	import SearchSummary from './SearchSummary.svelte';
	import SeoCard from './SeoCard.svelte';
	import Totals from './Totals.svelte';

	const isAdmin = $derived((await getCurrentUser()).role === 'admin');
	const isConnected = $derived(await hasSearchConsole());
	const overview = $derived(await getContentOverview());
</script>

<AdminPage title="Dashboard">
	<DashboardActions />
	<div class="@container grid grid-cols-1 gap-6">
		<Totals counts={overview.counts} />
		<div class="grid grid-cols-1 gap-6 @3xl:grid-cols-2">
			<LatestCard latest={overview.latest} />
			<ContentCard counts={overview.counts} files={overview.files} />
		</div>
		<div class={['grid grid-cols-1 gap-6', isAdmin && '@3xl:grid-cols-2']}>
			<SeoCard />
			{#if isAdmin}<LaunchCard />{/if}
		</div>
		<!-- Editors can't connect it, so they only see it once an admin did. -->
		{#if isConnected || isAdmin}<SearchSummary {isConnected} />{/if}
	</div>
</AdminPage>
