<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import type { CmsConfig } from '../core/config.js';
	import BuiltInErrorPage from './BuiltInErrorPage.svelte';
	import ErrorPage from './ErrorPage.svelte';
	import SiteIcons from './SiteIcons.svelte';

	/** What someone gets instead of a page that failed. Goes in the app's `src/routes/+error.svelte`. */
	let { config }: { config: CmsConfig } = $props();

	// The next page is loaded anew. SvelteKit would leave an error page that came from the server on the
	// screen, above the next one. What the browser has may be what is broken, too.
	beforeNavigate(({ to, type, willUnload, cancel }) => {
		if (willUnload || !to) return;
		// With the Back button, the browser already has the other address.
		if (type === 'popstate') return location.reload();
		cancel();
		location.href = to.url.href;
	});

	const isAdmin = $derived(/^\/_(\/|$)/.test(page.url.pathname));
</script>

<!-- Each part can fail for the same reason as the page, so each has something simpler to fall back to. -->
<svelte:boundary>
	<SiteIcons />
	{#snippet failed()}{/snippet}
</svelte:boundary>

<svelte:boundary>
	{#if isAdmin}
		<!-- Visitors never download it. -->
		{const { default: AdminErrorPage } = await import('../admin/AdminErrorPage.svelte')}
		<AdminErrorPage {config} status={page.status} message={page.error?.message} />
	{:else}
		<ErrorPage {config} status={page.status} />
	{/if}
	{#snippet failed()}<BuiltInErrorPage status={page.status} />{/snippet}
</svelte:boundary>
