<script lang="ts">
	import { page } from '$app/state';
	import type { CmsConfig } from '../core/config.js';
	import { readListQuery } from '../core/pagination.js';
	import { readListParams } from '../core/visitors.js';
	import { getPage } from '../remote/pages.remote.js';
	import FollowRedirect from './FollowRedirect.svelte';
	import MaintenancePage from './MaintenancePage.svelte';
	import PageView from './PageView.svelte';

	/** What visitors get at a path. */
	let { config, path }: { config: CmsConfig; path: string } = $props();

	const params = $derived(readListParams(config, page.url));
	const result = $derived(await getPage({ path, page: readListQuery(page.url).page, params }));
</script>

<svelte:head>
	{#if 'canonical' in result && result.canonical}
		<!-- Search engines would otherwise list every way to filter and sort as a page of its own. -->
		<link rel="canonical" href={result.canonical} />
	{/if}
	{#if 'index' in result && !result.index}<meta name="robots" content="noindex" />{/if}
</svelte:head>

{#if 'maintenance' in result}
	<MaintenancePage message={result.maintenance} />
{:else if 'redirectTo' in result}
	<FollowRedirect to={result.redirectTo} />
{:else}
	<PageView {config} page={result} />
{/if}
