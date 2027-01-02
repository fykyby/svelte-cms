<script lang="ts">
	import type { Snippet } from 'svelte';
	import { getLabel } from '../core/labels.js';
	import { findBlock, getBlockLabel, findLayout, type CmsConfig } from '../core/config.js';
	import type { Fields, FieldValues } from '../core/fields.js';
	import type { PageContent } from '../core/content.js';

	interface Props {
		config: CmsConfig;
		page: PageContent;
		/**
		 * Takes the place of a block or layout whose component fails, by its label. Without it, the whole
		 * page fails.
		 */
		broken?: Snippet<[label: string]>;
	}

	/** A page in its layout. */
	let { config, page, broken }: Props = $props();

	const layout = $derived(findLayout(config, page.layout.name));
	const Layout = $derived(layout?.component);
	// The server has already matched the content with the layout's fields.
	const layoutData = $derived(page.layout.data as FieldValues<Fields>);
	const title = $derived(layout?.definition.title?.(page.title, layoutData) ?? page.title);
	const blocks = $derived(
		page.blocks.map((block) => {
			const found = findBlock(config, block.type);
			return { ...block, Block: found?.component, label: getBlockLabel(config, block.type) };
		})
	);
</script>

<svelte:head>
	<title>{title}</title>
	{#if page.description}<meta name="description" content={page.description} />{/if}
</svelte:head>

{#snippet content()}
	{#each blocks as { id, data, Block, label } (id)}
		{#if broken}
			<svelte:boundary>
				<Block {...data} />
				{#snippet failed()}{@render broken(label)}{/snippet}
			</svelte:boundary>
		{:else}
			<Block {...data} />
		{/if}
	{/each}
{/snippet}

{#if Layout && broken}
	<svelte:boundary>
		<Layout {...layoutData} breadcrumbs={page.breadcrumbs} children={content} />
		{#snippet failed()}
			{@render broken(layout ? getLabel(layout.definition) : page.layout.name)}
			{@render content()}
		{/snippet}
	</svelte:boundary>
{:else if Layout}
	<Layout {...layoutData} breadcrumbs={page.breadcrumbs} children={content} />
{:else}
	{@render content()}
{/if}
