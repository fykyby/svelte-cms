<script lang="ts">
	import { page } from '$app/state';
	import type { CmsConfig } from '../core/config.js';
	import { readListQuery } from '../core/pagination.js';
	import { readListParams } from '../core/visitors.js';
	import { getPage } from '../remote/pages.remote.js';
	import FollowRedirect from './FollowRedirect.svelte';
	import LeadToLogin from './LeadToLogin.svelte';
	import MaintenancePage from './MaintenancePage.svelte';
	import PageMetadata from './PageMetadata.svelte';
	import PageView from './PageView.svelte';

	/** What visitors get at a path. */
	let { config, path }: { config: CmsConfig; path: string } = $props();

	const params = $derived(readListParams(config, page.url));
	const query = $derived(getPage({ path, page: readListQuery(page.url).page, params }));
	const result = $derived(await query);
</script>

<svelte:head>
	{#if 'index' in result && !result.index}<meta name="robots" content="noindex" />{/if}
</svelte:head>

{#if 'maintenance' in result}
	<MaintenancePage message={result.maintenance} />
{:else if 'redirectTo' in result}
	<FollowRedirect to={result.redirectTo} />
{:else if 'loginAt' in result}
	<LeadToLogin {query} />
{:else}
	{#if result.metadata}<PageMetadata page={result} metadata={result.metadata} />{/if}
	<PageView {config} page={result} />
{/if}
