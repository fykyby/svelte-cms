<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import { getContentOverview } from '../../remote/admin-dashboard.remote.js';
	import { hasSearchConsole } from '../../remote/admin-search-performance.remote.js';
	import { getAccess } from '../access.js';
	import AdminPage from '../AdminPage.svelte';
	import ContentCard from './ContentCard.svelte';
	import DashboardActions from './DashboardActions.svelte';
	import LatestCard from './LatestCard.svelte';
	import LaunchCard from './LaunchCard.svelte';
	import SearchSummary from './SearchSummary.svelte';
	import SeoCard from './SeoCard.svelte';
	import Totals from './Totals.svelte';

	const access = getAccess();
	const canLaunch = $derived(access.can('site-settings.edit'));
	const canCheckSeo = $derived(access.can('seo-check.view'));
	const isConnected = $derived(await hasSearchConsole());
	const overview = $derived(await getContentOverview());
</script>

<AdminPage title={m.dashboard()}>
	<DashboardActions />
	<div class="@container grid grid-cols-1 gap-6">
		<Totals counts={overview.counts} />
		<div class="grid grid-cols-1 gap-6 @3xl:grid-cols-2">
			<LatestCard latest={overview.latest} />
			<ContentCard counts={overview.counts} files={overview.files} />
		</div>
		{#if canCheckSeo || canLaunch}
			<div class={['grid grid-cols-1 gap-6', canCheckSeo && canLaunch && '@3xl:grid-cols-2']}>
				{#if canCheckSeo}<SeoCard />{/if}
				{#if canLaunch}<LaunchCard />{/if}
			</div>
		{/if}
		<!-- Those who can't connect it only see it once someone did. -->
		{#if isConnected || access.can('seo-settings.edit')}<SearchSummary {isConnected} />{/if}
	</div>
</AdminPage>
