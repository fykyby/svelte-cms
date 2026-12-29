<script lang="ts">
	import { findBlock, findLayout, type CmsConfig } from '../core/config.js';
	import { getPage } from '../remote/pages.remote.js';

	interface Props {
		config: CmsConfig;
		/** The page's path, from the catch-all route's params. */
		path: string;
	}

	let { config, path }: Props = $props();

	const page = $derived(await getPage(path));
	const Layout = $derived(findLayout(config, page.layout.name)?.component);
	const blocks = $derived(
		page.blocks.map((block) => ({ ...block, Block: findBlock(config, block.type)?.component }))
	);
</script>

<svelte:head>
	<title>{page.title}</title>
	{#if page.description}<meta name="description" content={page.description} />{/if}
</svelte:head>

{#snippet content()}
	{#each blocks as { id, data, Block } (id)}
		<Block {...data} />
	{/each}
{/snippet}

{#if Layout}
	<Layout {...page.layout.data} children={content} />
{:else}
	{@render content()}
{/if}
