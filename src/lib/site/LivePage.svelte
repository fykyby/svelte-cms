<script lang="ts">
	import { findBlock, findLayout, type CmsConfig } from '../core/config.js';
	import type { Fields, FieldValues } from '../core/fields.js';
	import type { PageContent } from '../core/content.js';

	let { config, page }: { config: CmsConfig; page: PageContent } = $props();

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
