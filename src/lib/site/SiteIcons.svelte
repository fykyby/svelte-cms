<script lang="ts">
	import { getSiteIcons } from '../remote/pages.remote.js';

	/** The favicon from the site settings. Without one, browsers look for the app's `/favicon.ico`. */
	const icons = $derived(await getSiteIcons());
</script>

<svelte:head>
	{#each icons as { rel, sizes, href } (href)}
		<link {rel} {sizes} {href} type="image/png" />
	{/each}
</svelte:head>
