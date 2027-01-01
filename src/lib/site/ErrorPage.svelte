<script lang="ts">
	import type { CmsConfig } from '../core/config.js';
	import { getErrorPage } from '../remote/pages.remote.js';
	import BuiltInErrorPage from './BuiltInErrorPage.svelte';
	import PageView from './PageView.svelte';

	/** The page that an editor chose for errors, or the built-in one. */
	let { config, status }: { config: CmsConfig; status: number } = $props();

	const content = $derived(await getErrorPage(status));
</script>

{#if content}
	<svelte:boundary>
		<PageView {config} page={content} />
		{#snippet failed()}
			<!-- The layout may be what fails, as it is on most pages. The text can do without it. -->
			<main>
				<PageView {config} page={{ ...content, layout: { name: '', data: {} } }} />
			</main>
		{/snippet}
	</svelte:boundary>
{:else}
	<BuiltInErrorPage {status} />
{/if}
