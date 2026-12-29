<script lang="ts">
	import { findBlock, findLayout, type CmsConfig } from '../core/config.js';
	import type { Fields, FieldValues } from '../core/fields.js';
	import { getPage } from '../remote/pages.remote.js';

	interface Props {
		config: CmsConfig;
		/** The page's path, from the catch-all route's params. */
		path: string;
	}

	let { config, path }: Props = $props();

	const page = $derived(await getPage(path));
	const layout = $derived(findLayout(config, page.layout.name));
	const Layout = $derived(layout?.component);
	// The server has already matched the content with the layout's fields.
	const layoutData = $derived(page.layout.data as FieldValues<Fields>);
	const title = $derived(layout?.definition.title?.(page.title, layoutData) ?? page.title);
	const blocks = $derived(
		page.blocks.map((block) => ({ ...block, Block: findBlock(config, block.type)?.component }))
	);
</script>

<svelte:head>
	<title>{title}</title>
	{#if page.description}<meta name="description" content={page.description} />{/if}
</svelte:head>

{#snippet content()}
	{#each blocks as { id, data, Block } (id)}
		<Block {...data} />
	{/each}
{/snippet}

{#if Layout}
	<Layout {...layoutData} children={content} />
{:else}
	{@render content()}
{/if}
