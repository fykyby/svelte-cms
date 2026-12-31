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

	// While a redirect is followed, the page before it stays on the screen, as with any other link.
	let last: Exclude<typeof result, { redirectTo: string } | { loginAt: string }> | undefined;
	const shown = $derived.by(() => {
		if (!('redirectTo' in result || 'loginAt' in result)) last = result;
		return last;
	});
</script>

<svelte:head>
	{#if shown && 'index' in shown && !shown.index}<meta name="robots" content="noindex" />{/if}
</svelte:head>

{#if 'redirectTo' in result}
	<FollowRedirect to={result.redirectTo} />
{:else if 'loginAt' in result}
	<LeadToLogin {query} />
{/if}

{#if shown && 'maintenance' in shown}
	<MaintenancePage message={shown.maintenance} />
{:else if shown}
	{#if shown.metadata}<PageMetadata page={shown} metadata={shown.metadata} />{/if}
	<PageView {config} page={shown} />
{/if}
