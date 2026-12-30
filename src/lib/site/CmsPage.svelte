<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import type { CmsConfig } from '../core/config.js';
	import { MEDIA_FILES_PATH } from '../core/media.js';
	import { readListQuery } from '../core/pagination.js';
	import { readListParams } from '../core/visitors.js';
	import { getPage } from '../remote/pages.remote.js';
	import FollowRedirect from './FollowRedirect.svelte';
	import LivePage from './LivePage.svelte';
	import SiteIcons from './SiteIcons.svelte';

	interface Props {
		config: CmsConfig;
		/** The page's path, from the catch-all route's params. */
		path: string;
	}

	let { config, path }: Props = $props();

	// Files aren't pages. The browser downloads them, and stays on this page.
	beforeNavigate(({ to, willUnload, cancel }) => {
		if (willUnload || !to?.url.pathname.startsWith(`${MEDIA_FILES_PATH}/`)) return;
		cancel();
		location.href = to.url.href;
	});

	const params = $derived(readListParams(config, page.url));
	const result = $derived(await getPage({ path, page: readListQuery(page.url).page, params }));
</script>

<svelte:head>
	<!-- Search engines would otherwise list every way to filter and sort as a page of its own. -->
	{#if Object.keys(params).length}
		<link rel="canonical" href={page.url.origin + page.url.pathname} />
	{/if}
</svelte:head>

<SiteIcons />

{#if 'redirectTo' in result}
	<FollowRedirect to={result.redirectTo} />
{:else}
	<LivePage {config} page={result} />
{/if}
