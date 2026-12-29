<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import type { CmsConfig } from '../core/config.js';
	import { MEDIA_FILES_PATH } from '../core/media.js';
	import { getPage } from '../remote/pages.remote.js';
	import FollowRedirect from './FollowRedirect.svelte';
	import LivePage from './LivePage.svelte';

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

	const result = $derived(await getPage(path));
</script>

{#if 'redirectTo' in result}
	<FollowRedirect to={result.redirectTo} />
{:else}
	<LivePage {config} page={result} />
{/if}
