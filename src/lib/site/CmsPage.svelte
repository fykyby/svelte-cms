<script lang="ts">
	import type { CmsConfig } from '../core/config.js';
	import { getPage } from '../remote/pages.remote.js';
	import FollowRedirect from './FollowRedirect.svelte';
	import LivePage from './LivePage.svelte';

	interface Props {
		config: CmsConfig;
		/** The page's path, from the catch-all route's params. */
		path: string;
	}

	let { config, path }: Props = $props();

	const result = $derived(await getPage(path));
</script>

{#if 'redirectTo' in result}
	<FollowRedirect to={result.redirectTo} />
{:else}
	<LivePage {config} page={result} />
{/if}
