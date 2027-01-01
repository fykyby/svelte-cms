<script lang="ts">
	import type { PageContent } from '../core/content.js';
	import type { PageMetadata } from '../core/page-metadata.js';

	interface Props {
		page: Pick<PageContent, 'title' | 'description'>;
		metadata: PageMetadata;
	}

	/** What search engines and shared links need, besides the title and description of the page. */
	let { page, metadata }: Props = $props();

	const { canonical, siteName, image, structuredData, verification } = $derived(metadata);
</script>

<svelte:head>
	<!-- Search engines would otherwise list every way to filter and sort as a page of its own. -->
	<link rel="canonical" href={canonical} />

	<meta property="og:type" content="website" />
	<meta property="og:url" content={canonical} />
	<meta property="og:title" content={page.title} />
	{#if page.description}<meta property="og:description" content={page.description} />{/if}
	{#if siteName}<meta property="og:site_name" content={siteName} />{/if}
	{#if image}
		<meta property="og:image" content={image.url} />
		{#if image.size}
			<meta property="og:image:width" content={String(image.size.width)} />
			<meta property="og:image:height" content={String(image.size.height)} />
		{/if}
		{#if image.alt}<meta property="og:image:alt" content={image.alt} />{/if}
	{/if}
	<!-- X takes the rest from the ones above. -->
	<meta name="twitter:card" content={image ? 'summary_large_image' : 'summary'} />

	{#each verification as { name, content } (name + content)}<meta {name} {content} />{/each}

	{#if structuredData}
		<!-- `writeStructuredData` leaves nothing in it that could end the script. -->
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html `<script type="application/ld+json">${structuredData}</` + 'script>'}
	{/if}
</svelte:head>
