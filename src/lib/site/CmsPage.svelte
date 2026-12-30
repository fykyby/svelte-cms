<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import type { CmsConfig } from '../core/config.js';
	import { MEDIA_FILES_PATH } from '../core/media.js';
	import { readPreviewPath } from '../core/paths.js';
	import PublishedPage from './PublishedPage.svelte';
	import SiteIcons from './SiteIcons.svelte';

	interface Props {
		config: CmsConfig;
		/** The page's path, from the catch-all route's params. */
		path: string;
	}

	let { config, path }: Props = $props();

	const previewed = $derived(readPreviewPath(path));

	// Files aren't pages. The browser downloads them, and stays on this page.
	beforeNavigate(({ to, willUnload, cancel }) => {
		if (willUnload || !to?.url.pathname.startsWith(`${MEDIA_FILES_PATH}/`)) return;
		cancel();
		location.href = to.url.href;
	});
</script>

<SiteIcons />

{#if previewed === undefined}
	<PublishedPage {config} {path} />
{:else}
	<!-- Visitors never download it. -->
	{const { default: PreviewPage } = await import('../admin/preview/PreviewPage.svelte')}
	<PreviewPage {config} path={previewed} />
{/if}
